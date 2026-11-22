# Learnchive v1.1.1 → v2.0.0 升级说明

本版本是 Major Release：产品更名为 **Learnchive**，并加入文档上传、试卷分析、成绩/错题关联、英语工具整合和 AI 闪卡安全审查。

## 1. 兼容性

v2.0.0 对 v1.1.1 数据库采用**只增不删**的迁移：

- 新增 `exam_papers`、`exam_paper_files`、`exam_questions`、`flashcard_generation_batches` 表。
- `uploads` 增加 `kind`、`extracted_text`、`page_count`。
- `grades` 增加 `paper_id`。
- `error_records` 增加 `paper_id`、`paper_question_id`、`exam_date`、`question_no`。
- `flashcards` 增加 `source_batch_id`、`last_result`。

迁移由应用启动时的 `init_schema` 在 `BEGIN IMMEDIATE` 事务中执行；可重复运行，不需要删除旧数据，不需要单独重建数据库。`scripts/migrate_v2.py` 是对同一流程的运维包装。

迁移顺序固定为：

1. 在事务内执行建表语句；
2. 给旧表补 `paper_id`、`kind` 等新增列；
3. 在补列完成后创建 `idx_errors_paper`、`idx_grades_paper`；
4. 回填 active token、确保默认用户存在，最后提交。

依赖新增列的索引不会再在补列之前执行。失败时整体回滚，不保留半迁移状态。

## 2. 新增依赖

```bash
pip install -r requirements.txt
```

新增 Python 包：

- `python-docx`：DOCX 文本提取。
- `pypdf`：文本型 PDF 提取。
- `python-docx` 会引入 `lxml`；ARM64 上若无可用 wheel，需要 `build-essential libxml2-dev libxslt1-dev`，以目标机 `pip install` 结果为准。

旧版 DOC 依赖服务器安装以下任一命令行工具：

```bash
sudo apt-get install antiword
# 或
sudo apt-get install catdoc
```

未安装时上传 DOC 会返回明确的 `DOCUMENT_PARSE_ERROR`，不会把二进制文件当文本处理。

DOC 解析资源边界：输入最大 20 MB，子进程超时 20 秒，stdout 最大 5 MB，stderr 最大 64 KB。stdout/stderr 使用有界管道读取；任一超限都会终止并回收子进程，返回 `DOCUMENT_PARSE_ERROR`。

## 3. 升级前备份

当前生产是 **v1.1.1**，但实际代码目录必须以 `systemctl show` 为准，不能假定仍然是 v1.1.0 的目录：

```bash
OLD_CODE="$(systemctl show -p WorkingDirectory --value studyflow)"
ENV_FILE="$(systemctl show -p EnvironmentFiles --value studyflow)"
printf 'OLD_CODE=%s\nENV_FILE=%s\n' "$OLD_CODE" "$ENV_FILE"
test -d "$OLD_CODE" || { echo '旧代码目录不存在，停止'; exit 1; }
test -f "$ENV_FILE" || { echo '生产 .env 不存在，停止'; exit 1; }
```

停止写入后使用旧版本目录中的快照脚本，显式指定数据库、uploads 和备份目录：

```bash
sudo systemctl stop studyflow

sudo -u studyflow /opt/studyflow/.venv/bin/python \
  "$OLD_CODE/scripts/backup_snapshot.py" \
  --database /opt/studyflow/data/studyflow.db \
  --uploads /opt/studyflow/data/uploads \
  --backup-root /opt/studyflow/data/backups \
  --label pre-v2.0.0
```

确认快照中的 `manifest.json`：

- `integrity_check: "ok"`
- `restore.restore_verified: true`
- 表计数与文件 SHA-256 完整

将快照复制到离线介质。不要只根据文件存在判断成功。

## 4. 部署代码

保留旧目录，不覆盖生产数据：

```bash
NEW_CODE=/opt/studyflow-v2.0.0
test ! -e "$NEW_CODE" || { echo '目标目录已存在，停止'; exit 1; }
sudo install -d -o studyflow -g studyflow "$NEW_CODE"

# 只有本地仓库已有 v2.0.0 Tag 时才能执行；Tag 在 Push 前不能从远程获取。
git -C "$OLD_CODE" rev-parse --verify v2.0.0^{} || {
  echo '本地没有 v2.0.0 Tag；先取得已审核的发布包，不要用其他分支覆盖'; exit 1;
}
sudo -u studyflow git -C "$OLD_CODE" archive --format=tar v2.0.0 \
  | sudo tar -x -C "$NEW_CODE"
sudo chown -R studyflow:studyflow "$NEW_CODE"
```

不要复制生产 `.env` 到新目录；继续由 systemd 的 `EnvironmentFile` 指向原配置。不要复制 `scripts/seed_classroom_grades.py`（不属于发布内容）。

安装依赖：

```bash
sudo -u studyflow /opt/studyflow/.venv/bin/pip install -r "$NEW_CODE/requirements.txt"
sudo -u studyflow /opt/studyflow/.venv/bin/pip check
```

## 5. 执行迁移

迁移脚本不会自动查找 `.env`，也不会使用新代码目录下的默认数据库。必须显式提供生产数据库和 uploads 目录的绝对路径：

```bash
DB=/opt/studyflow/data/studyflow.db
UPLOADS=/opt/studyflow/data/uploads

sudo -u studyflow /opt/studyflow/.venv/bin/python \
  "$NEW_CODE/scripts/migrate_v2.py" --check \
  --database "$DB" --uploads "$UPLOADS"
```

`--check` 使用 SQLite 只读、`query_only` 连接，只打印 schema 状态，不执行迁移、不修改数据库文件。

确认检查输出中的 `Database` 和 `Uploads` 正是生产路径后，执行迁移：

```bash
sudo -u studyflow /opt/studyflow/.venv/bin/python \
  "$NEW_CODE/scripts/migrate_v2.py" \
  --database "$DB" --uploads "$UPLOADS"
```

也可以让脚本只从指定 env 文件读取 `DATABASE_PATH` 和 `UPLOAD_DIR`，不会把其他密钥打印出来：

```bash
sudo -u studyflow /opt/studyflow/.venv/bin/python \
  "$NEW_CODE/scripts/migrate_v2.py" \
  --env-file "$ENV_FILE"
```

注意：

- 路径必须是绝对路径。
- 数据库文件必须已经存在；脚本不会创建空数据库。
- uploads 目录必须已经存在。
- 如果目标数据库没有 `users` 表，脚本拒绝执行。
- `--check` 不是迁移，不能替代实际迁移。

确认迁移无误后，再由 systemd 启动新服务：

```bash
sudo systemctl start studyflow
sudo systemctl status studyflow --no-pager
```

不要依赖交互式 shell 的当前目录或新代码目录下的 `.env`。systemd 的 `EnvironmentFile` 与该脚本的 `--env-file` 是两条独立路径：前者用于服务启动，后者仅用于迁移脚本解析数据库和上传目录。

检查应看到 `exam_*` 表和 `error_records` 的新列，且原有 `users/grades/error_records/uploads/flashcards` 计数不减少。

## 6. 切换 systemd

使用 drop-in 保留原 unit，便于回滚：

```bash
sudo mkdir -p /etc/systemd/system/studyflow.service.d
sudo tee /etc/systemd/system/studyflow.service.d/20-v2.0.0.conf >/dev/null <<EOF
[Service]
WorkingDirectory=$NEW_CODE
Environment=STUDYFLOW_APP_DIR=/opt/studyflow
Environment=STUDYFLOW_LOG_DIR=/opt/studyflow/logs
ExecStart=
ExecStart=/opt/studyflow/.venv/bin/gunicorn --config $NEW_CODE/deploy/gunicorn.conf.py wsgi:app
EOF

sudo systemctl daemon-reload
sudo systemctl start studyflow
sudo systemctl status studyflow --no-pager
```

`EnvironmentFile` 继续读取原来的生产 `.env`；不要为了品牌重命名修改 `DATABASE_PATH`、`UPLOAD_DIR` 或密钥。

### 6.1 反向代理请求体限制

后端 v2 的请求上限为 100 MB，代理层必须至少覆盖同一大小：

- Nginx：`client_max_body_size 100m;`
- Caddy：显式配置 `request_body { max_size 100MB }`
- 还要核对 Caddy/Nginx 的超时设置是否足够覆盖 PDF/DOCX 解析。

代理层限制与应用层限制是两层独立检查；任何一层过小，用户都会在上传阶段失败。仓库没有实际 Caddy 站点配置，必须在目标机核对；不要修改生产代理配置后再验证。

## 7. 升级后验收

- `/api/meta` 返回 `app.name = Learnchive`、`version = 2.0.0`。
- 登录、注册、邮箱验证、访客模式正常。
- 原有任务、成绩、笔记、错题、闪卡、上传文件仍可读取。
- 一次上传 9 张图片成功；10 张返回 `TOO_MANY_FILES`。
- DOCX/PDF 上传后可提取文本；损坏文件返回明确错误。
- 英语工具可在作文批改、表达润色、长难句分析之间切换。
- 试卷分析支持题卡合一/题卡分离；识别结果可编辑后保存。
- 勾选错题后进入错题本；勾选成绩后进入成绩分析，点击成绩可跳转到对应错题。
- 闪卡自主生成先经过服务端安全审查；拒绝和审查异常都不会保存卡片。
- 答错/不知道的闪卡会被安排到复习队列。

## 8. 回滚

### 代码回滚

```bash
sudo systemctl stop studyflow
sudo rm /etc/systemd/system/studyflow.service.d/20-v2.0.0.conf
sudo systemctl daemon-reload
sudo systemctl start studyflow
```

v2 只新增可空列和新表，v1.1.1 代码会忽略它们；通常代码回滚即可。不要删除 v2 目录或数据库。

### 数据回滚

仅在确认迁移/升级造成数据损坏时：

```bash
sudo systemctl stop studyflow
sudo -u studyflow /opt/studyflow/.venv/bin/python \
  "$OLD_CODE/scripts/restore_snapshot.py" \
  --backup-db /opt/studyflow/data/backups/pre-v2.0.0-时间戳/studyflow.db \
  --database /opt/studyflow/data/studyflow.db \
  --uploads /opt/studyflow/data/uploads \
  --backup-root /opt/studyflow/data/backups
```

`restore_snapshot.py` 只恢复数据库；uploads 需按 manifest 核对后手动恢复。升级后已产生的业务写入可能丢失，执行前必须由操作员确认。

## 9. 邮件品牌、旧库结构与限流

### 邮件品牌

代码默认发件人已改为 Learnchive，但生产 `.env` 可能仍设置旧值。升级前只检查展示名，不打印 SMTP 密码：

```bash
grep '^MAIL_FROM=' "$ENV_FILE" || true
```

如果显示名仍是 `StudyFlow`，只修改 `MAIL_FROM` 的显示名，保留原 SMTP 主机、端口、账号、密码和 TLS 配置。不要为了品牌重命名而更换发信账号。

### 旧库与新库的外键差异

新数据库的 `error_records.paper_id`、`grades.paper_id` 带外键定义；v1.1.1 旧库通过 `ALTER TABLE ADD COLUMN` 补列时，SQLite 不会给旧表补外键。应用层仍会校验 `paper_id` 归属，因此不通过重建旧表来补外键。若未来需要严格数据库约束，应设计独立的在线重建迁移并先做完整备份。

### 限流

AI 和上传端点使用现有 SQLite `login_rate_limits` 表做每用户限流，默认：

- AI：120 次/小时/用户；
- 上传：30 次/小时/用户。

限流存储不可用时返回 503，不把它伪装成 429。该策略是单机 SQLite 级别的轻量保护，不是分布式配额系统。

### 演示数据与未验证项

`scripts/seed_classroom_grades.py` 是独立的课堂演示数据脚本，不参与 Flask 启动，默认写入独立演示数据库并拒绝写入 `data/studyflow.db`。没有明确产品需求时不要纳入 v2.0.0 发布。

浏览器 E2E 尚未在当前环境执行；英语工具、上传、试卷分析、成绩跳转和闪卡复习仍需在真实浏览器中验收。

## 10. 已知限制

- 扫描版 PDF 无法提取文本，会明确提示“没有可提取的文本”。
- DOC 需要 antiword/catdoc；未安装时不会静默失败。
- AI 识别结果始终需要人工核对；尤其是 OCR、题号和答题卡匹配。
- 真实 AI、SMTP、Caddy/Nginx、ARM64 和生产部署仍需实机验证。

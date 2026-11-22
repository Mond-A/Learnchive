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

## 2. 新增依赖

```bash
pip install -r requirements.txt
```

新增 Python 包：

- `python-docx`：DOCX 文本提取。
- `pypdf`：文本型 PDF 提取。

旧版 DOC 依赖服务器安装以下任一命令行工具：

```bash
sudo apt-get install antiword
# 或
sudo apt-get install catdoc
```

未安装时上传 DOC 会返回明确的 `DOCUMENT_PARSE_ERROR`，不会把二进制文件当文本处理。

## 3. 升级前备份

停止写入后使用现有快照脚本，显式指定数据库、uploads 和备份目录：

```bash
sudo systemctl stop studyflow

sudo -u studyflow /opt/studyflow/.venv/bin/python \
  /opt/studyflow-v1.1.0/scripts/backup_snapshot.py \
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
NEW=/opt/studyflow-v2.0.0
sudo install -d -o studyflow -g studyflow "$NEW"
sudo -u studyflow git -C /opt/studyflow-v1.1.0 archive --format=tar v2.0.0 \
  | sudo tar -x -C "$NEW"
sudo chown -R studyflow:studyflow "$NEW"
```

不要复制生产 `.env` 到新目录；继续由 systemd 的 `EnvironmentFile` 指向原配置。不要复制 `scripts/seed_classroom_grades.py`（不属于发布内容）。

安装依赖：

```bash
sudo -u studyflow /opt/studyflow/.venv/bin/pip install -r "$NEW/requirements.txt"
sudo -u studyflow /opt/studyflow/.venv/bin/pip check
```

## 5. 执行迁移

迁移会随服务启动自动执行。推荐在原有 systemd 环境中启动，由 `EnvironmentFile` 加载生产配置：

```bash
sudo systemctl start studyflow
sudo systemctl status studyflow --no-pager
```

如需单独检查，必须在已经安全加载生产 `.env` 的受控 shell 中运行（不要把密钥写在命令行或文档里）：

```bash
/opt/studyflow/.venv/bin/python /opt/studyflow-v2.0.0/scripts/migrate_v2.py --check
```

检查应看到 `exam_*` 表和 `error_records` 的新列，且原有 `users/grades/error_records/uploads/flashcards` 计数不减少。

## 6. 切换 systemd

使用 drop-in 保留原 unit，便于回滚：

```bash
sudo mkdir -p /etc/systemd/system/studyflow.service.d
sudo tee /etc/systemd/system/studyflow.service.d/20-v2.0.0.conf >/dev/null <<'EOF'
[Service]
WorkingDirectory=/opt/studyflow-v2.0.0
Environment=STUDYFLOW_APP_DIR=/opt/studyflow
Environment=STUDYFLOW_LOG_DIR=/opt/studyflow/logs
ExecStart=
ExecStart=/opt/studyflow/.venv/bin/gunicorn --config /opt/studyflow-v2.0.0/deploy/gunicorn.conf.py wsgi:app
EOF

sudo systemctl daemon-reload
sudo systemctl start studyflow
sudo systemctl status studyflow --no-pager
```

`EnvironmentFile` 继续读取原来的生产 `.env`；不要为了品牌重命名修改 `DATABASE_PATH`、`UPLOAD_DIR` 或密钥。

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
  /opt/studyflow-v1.1.0/scripts/restore_snapshot.py \
  --backup-db /opt/studyflow/data/backups/pre-v2.0.0-时间戳/studyflow.db \
  --database /opt/studyflow/data/studyflow.db \
  --uploads /opt/studyflow/data/uploads \
  --backup-root /opt/studyflow/data/backups
```

`restore_snapshot.py` 只恢复数据库；uploads 需按 manifest 核对后手动恢复。升级后已产生的业务写入可能丢失，执行前必须由操作员确认。

## 9. 已知限制

- 扫描版 PDF 无法提取文本，会明确提示“没有可提取的文本”。
- DOC 需要 antiword/catdoc；未安装时不会静默失败。
- AI 识别结果始终需要人工核对；尤其是 OCR、题号和答题卡匹配。
- 自动备份、真实 SMTP、生产 ARM64 部署验证仍由运维在维护窗口完成。

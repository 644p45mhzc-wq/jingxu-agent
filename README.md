# 竞序 · 复旦学生赛事与备赛助手

竞序帮助同学选比赛、安排训练，也让参加过比赛的人能把经验留给下一届。

| 网站入口 | 可以做什么 |
| --- | --- |
| 发现适合你的竞赛 | 按学科、难度、持续时间或参赛人数浏览赛事，点选画像关键词查看解读与出处。首页的「查看赛事知识库」可浏览全部分享，每场赛事的详情页也有该比赛的资料入口。 |
| 我的备赛 | 生成训练计划，在日历中查看安排、勾选任务并记录成果。在「共建知识库」里选一场比赛，分享资料或踩坑经验。 |
| 我的成长 | 维护个人能力档案，记录每天的投入与困难，回看多场比赛积累的成果。 |

投稿可以只写文字，也可以附上链接或一份不超过 5 MiB 的 PDF。知识库中已发布的分享保存在 Supabase，其他同学可以从自己的电脑访问。首次发布时会创建匿名身份，保留原浏览器的站点数据，就能在「我的分享」里撤回自己的内容。个人档案、备赛计划和成长记录保存在当前浏览器。

## 本地运行

项目使用 Python 3.12、FastAPI 和原生 HTML、CSS、JavaScript。下面的命令适用于 macOS 和 Linux。

```sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

在 `.env` 中填写所需配置。

| 功能 | 环境变量 |
| --- | --- |
| AI 对话、个性化计划和画像生成 | `DEEPSEEK_API_KEY` 为服务端密钥，`DEEPSEEK_MODEL` 为所用模型名。 |
| 共享赛事知识库 | `SUPABASE_URL` 为项目 URL，`SUPABASE_PUBLISHABLE_KEY` 为该项目的 Publishable key。 |

运行 `uvicorn backend.main:app --reload`，然后打开 [本地首页](http://127.0.0.1:8000)。只想浏览赛事、查看已有画像或体验模板计划时，可以直接启动。

## 首次初始化知识库

1. 在 Supabase 中启用 Data API，开放 `public` schema。在 SQL Editor 按文件名升序执行 [supabase/migrations](supabase/migrations) 中尚未执行的 SQL。
2. 在 Authentication 设置中允许新用户注册并启用 **Allow anonymous sign-ins**，同学即可免邮箱发布。
3. 将项目 URL 与 Publishable key 填入运行环境，重启网站后从首页的「查看赛事知识库」进入。

## 部署到 Render

将仓库连接到 Render Web Service。仓库根目录的 [render.yaml](render.yaml) 已指定 Python 运行环境、构建命令 `pip install -r requirements.txt`、启动命令 `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` 和健康检查路径 `/api/contests`。在服务的 Environment 中填写上表的四个变量，部署后打开 Render 分配的网址。

## 更新赛事画像

维护者更新赛事材料后，可运行 `python -m research.generate_portrait cumcm` 重新生成数学建模竞赛的画像。其他赛事使用相应的赛事 ID。程序会核对每个关键词所引用的原文，并将结果写入 [backend/portrait_data](backend/portrait_data)，供详情页直接读取。

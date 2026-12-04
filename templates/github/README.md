# 可选仓库自动化

这些配置放在 GitHub 不会识别为运行入口的目录中。模板默认不会定时检查依赖、创建依赖更新 PR、
执行推送/PR 检查、通过标签发版或部署官网。本地 `pnpm` 命令仍可手动使用。

用于实际产品时，审阅配置并只复制需要的文件：

| 示例                    | 启用位置                        | 启用后的触发方式                       |
| ----------------------- | ------------------------------- | -------------------------------------- |
| `dependabot.yml`        | `.github/dependabot.yml`        | 定时检查 npm、Cargo 和 Actions 依赖    |
| `workflows/ci.yml`      | `.github/workflows/ci.yml`      | 推送与 PR                              |
| `workflows/release.yml` | `.github/workflows/release.yml` | 推送 `v*` 标签                         |
| `workflows/website.yml` | `.github/workflows/website.yml` | 默认分支推送、发版工作流完成或手动运行 |

例如，只启用 CI：

```sh
mkdir -p .github/workflows
cp templates/github/workflows/ci.yml .github/workflows/ci.yml
```

Windows PowerShell：

```powershell
New-Item -ItemType Directory -Force .github/workflows | Out-Null
Copy-Item templates/github/workflows/ci.yml .github/workflows/ci.yml
```

将复制后的文件提交到产品仓库，GitHub 才会识别并启用它。发版前配置签名密钥，官网部署前配置
Pages，详细要求见[发布流程](../../docs/releases.md)与[官网文档](../../docs/website.md)。
Issue/PR 模板只供用户填写内容，不会运行任务，继续保留在 `.github/`。

要再次关闭已启用的自动化，将对应文件从 `.github/` 移回此目录并提交。已经排队或运行的任务需在
GitHub Actions 页面单独取消；移出配置只会阻止后续触发。

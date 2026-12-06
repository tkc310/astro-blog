# ドキュメント

ブログの開発に関する文書の入口です。概要は [README](../README.md)、開発の手順は [CONTRIBUTING.md](../CONTRIBUTING.md) を見てください。

| 文書                                                         | 中身                                                                              |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| [specs/blog-replace.md](./specs/blog-replace.md)             | リプレイス全体の要件と技術スタック（実装前に書く指示書）                          |
| [specs/microcms-migration.md](./specs/microcms-migration.md) | microCMS からの記事・画像・URL の移行の指示書                                     |
| [specs/design.md](./specs/design.md)                         | デザイン（白地のシンプルなデザイン）の指示書                                      |
| [specs/water-surface.md](./specs/water-surface.md)           | ページの上端の水面（触ると波紋が広がる）の指示書                                  |
| [cms.md](./cms.md)                                           | 管理画面（Sveltia CMS）の仕組み。ログインと記事の追加・編集の流れ（シーケンス図） |
| [writing-posts.md](./writing-posts.md)                       | 記事の投稿手順と注意点                                                            |
| [improvement-loop.md](./improvement-loop.md)                 | 改善ループ（気づく → 記録する → 直す → 再発を防ぐ → 振り返る）                    |
| [improvement/backlog.md](./improvement/backlog.md)           | 改善候補と、決まっていないことの一覧                                              |
| [improvement/log.md](./improvement/log.md)                   | 直したことの記録（1 改善 1 行）                                                   |
| [decisions/](./decisions/README.md)                          | 設計判断の記録（ADR）                                                             |
| [ai-agents.md](./ai-agents.md)                               | AI エージェントが読むファイルと、エージェントに任せるときの進め方                 |

設計のルールは [`rules/`](../rules/) にあります（`architecture.md`・`content.md`・`seo.md`）。

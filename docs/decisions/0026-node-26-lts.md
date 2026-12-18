# 0026 Node.js を 26 系（LTS）に上げる

- 日付: 2026-12-18
- 状態: 採用

## 背景

Node.js 26 が LTS になり、nodejs.org で「Latest LTS」と表示されている。2026-12-17 に 26.15.1 が出て、JSON.parse の重大な脆弱性（CVE-2026-143945）を直した。26.15.0 までの 26 系が対象で、24 系と 22 系は V8 が古く対象外（Node.js の告知）。

このブログはこれまで 24 系（24.22.1）で動かしていて、この脆弱性の対象ではない。ADR-0020 で「Node.js 26 が LTS になったら、`.node-version`・`mise.toml`・`@types/node` を一緒に上げる」と決めていた。

## 決定

- Node.js を 26.15.1 に上げる（`.node-version`・`mise.toml`）。26 系では脆弱性を直した 26.15.1 以上を使う
- `@types/node` を 26 系に上げる（ADR-0020 のとおり、動かす Node.js と同じメジャーに合わせる）
- `package.json` の `engines.node` を `>=26` にする

## 理由

- 最新の LTS に合わせ、ADR-0020 で予定していた上げ方をそのまま行う
- 26 系に上げる以上、脆弱性の対象にならない 26.15.1 より前の版は使わない

## 影響・トレードオフ

- GitHub Actions と Workers Builds は `.node-version` を読むので、どちらも 26.15.1 で動く
- 手元では `make setup`（mise か asdf）で 26.15.1 を入れ直す

# RTSystemDesigner の開発物一覧

| 開発物 | 内容 |
| --- | --- |
| [システム設計エディター](../src/App.tsx) | RTC、ROS 2 ノード、箱庭アセットの配置と接続、Deployment の編集 |
| [キャンバスのモジュール表示](../src/RTCNode.tsx) | インスタンス名、ポート、状態、配備先 Host の表示 |
| [カタログ取り込み](../src/moduleCatalog.ts) | モジュール種別に対応するカタログデータとノードの組み立て |
| [ROS 2 カタログ対応](../src/ros2Catalog.ts) | トピック、サービス、アクション、パラメーターの設計データへの変換 |
| [RTC プロファイル設定](../src/RTCProfileSettings.tsx) | RTC のプロファイルとコールバック設定 |
| [RTC.xml エディター](../src/RTCProfileXmlEditor.tsx) | RTC.xml の編集と設計との連携 |
| [設計データの型定義](../src/rtcTypes.ts) | モジュール、ポート、設定、配備情報のデータ構造 |
| [ローカルセッション連携](../local-sessions.ts) | ローカル統合モードで使うセッション API |
| [GitHub Pages の配備](../.github/workflows/deploy.yml) | Vite でビルドしたエディターを GitHub Pages へ公開 |

カタログ、エージェント向け手順、RTC の生成・実行ツールは [RTC-Agent-Tools](https://github.com/Nobu19800/RTC-Agent-Tools) で管理しています。

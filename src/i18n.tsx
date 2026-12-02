import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export type Language = 'en' | 'ja';

const labels: Record<string, readonly [string, string]> = {
  "Source Links": ["Source Links", "出典リンク"],
  "Repository": ["Repository", "リポジトリ"],
  "Source Directory": ["Source Directory", "ソースのディレクトリ"],
  "Package Source": ["Package Source", "パッケージの出典"],
  "Implementation Source": ["Implementation Source", "実装ソース"],
  "Upstream Registration": ["Upstream Registration", "上流の登録情報"],
  "Asset Catalog Entry": ["Asset Catalog Entry", "提供元のカタログ項目"],
  "InPorts": ["InPorts","入力ポート"],
  "OutPorts": ["OutPorts","出力ポート"],
  "InPort": ["InPort","入力ポート"],
  "OutPort": ["OutPort","出力ポート"],
  "Data InPort": ["Data InPort","データ入力ポート"],
  "Data OutPort": ["Data OutPort","データ出力ポート"],
  "ServicePort": ["ServicePort","サービスポート"],
  "ROS 2 Service / Action": ["ROS 2 Service / Action","ROS 2 サービス・アクション"],
  "Arguments (shell-style quoting)": ["Arguments (shell-style quoting)","引数（シェル形式の引用符）"],
  "Default Value": ["Default Value","既定値"],
  "Parameter Value": ["Parameter Value","パラメーター値"],
  "Required": ["Required","利用"],
  "Provided": ["Provided","提供"],
  "Consumer": ["Consumer","クライアント"],
  "Provider": ["Provider","サーバー"],
  "Variable Name": ["Variable Name","変数名"],
  "Unit": ["Unit","単位"],
  "Data Name": ["Data Name","データ名"],
  "Documented Default": ["Documented Default","仕様上の既定値"],
  "Documented Unit": ["Documented Unit","仕様上の単位"],
  "Data Range": ["Data Range","データ範囲"],
  "Constraint Description": ["Constraint Description","制約の説明"],
  "Type Description": ["Type Description","型の説明"],
  "Element Count": ["Element Count","要素数"],
  "Meaning": ["Meaning","意味"],
  "Production Frequency": ["Production Frequency","生成頻度"],
  "Processing Rate": ["Processing Rate","処理速度"],
  "Port Overview": ["Port Overview","ポートの概要"],
  "Return Value": ["Return Value","戻り値"],
  "Exceptions": ["Exceptions","例外"],
  "Precondition": ["Precondition","事前条件"],
  "Postcondition": ["Postcondition","事後条件"],
  "Event Port Name": ["Event Port Name","イベントポート名"],
  "Event Variable Name": ["Event Variable Name","イベント変数名"],
  "Event": ["Event","イベント"],
  "Source": ["Source","遷移元"],
  "Target": ["Target","遷移先"],
  "Processing": ["Processing","処理"],
  "catalog entries loaded": ["catalog entries loaded","件のカタログ項目を読み込みました"],
  "Failed to load": ["Failed to load","読み込み失敗"],
  "Loading RTC.xml": ["Loading RTC.xml","RTC.xml を読み込み中"],
  "RTC.xml module name mismatch": ["RTC.xml module name mismatch","RTC.xml のモジュール名が一致しません"],
  "Failed to load RTC.xml": ["Failed to load RTC.xml","RTC.xml を読み込めませんでした"],
  "JSON import error": ["JSON import error","JSON 読み込みエラー"],
  "RTC profile updated.": ["RTC profile updated.","RTC プロファイルを更新しました。"],
  "Invalid RTC.xml": ["Invalid RTC.xml","RTC.xml が不正です"],
  "Parameter": ["Parameter","パラメーター"],
  "Library": ["Library","ライブラリ"],
  "Name": ["Name","名前"],
  "JSON読込": ["Import JSON", "JSON 読込"],
  "JSON出力": ["Export JSON", "JSON 出力"],
  "+ モジュール追加": ["+ Add module", "+ モジュール追加"],
  "保存": ["Save", "保存"],
  "Sessionを読み込んでいます...": ["Loading session…", "セッションを読み込んでいます…"],
  "Sessionが指定されていません。": ["No session was specified.", "セッションが指定されていません。"],
  "Sessionの取得に失敗しました": ["Failed to load the session", "セッションの取得に失敗しました"],
  "Sessionにcomponentsまたはedgesがありません": ["The session must contain components and edges.", "セッションに components または edges がありません。"],
  "General": ["General", "基本"],
  "Deployment": ["Deployment", "デプロイメント"],
  "Configuration": ["Configuration", "構成"],
  "RTC Configuration": ["Configuration", "コンフィグレーション"],
  "Ports": ["Ports", "ポート"],
  "Implementation": ["Implementation", "実装"],
  "Container": ["Container", "コンテナ"],
  "Module Name": ["Module Name", "モジュール名"],
  "Module Kind": ["Module Kind", "モジュール種別"],
  "Hakoniwa Asset": ["Hakoniwa Asset", "箱庭アセット"],
  "ROS 2 Node": ["ROS 2 Node", "ROS 2 ノード"],
  "Instance Name": ["Instance Name", "インスタンス名"],
  "State": ["State", "状態"],
  "ACTIVE": ["Active", "活性"],
  "INACTIVE": ["Inactive", "非活性"],
  "ERROR": ["Error", "エラー"],
  "CREATED": ["Created", "生成済み"],
  "CORBA Name Servers": ["CORBA Name Servers", "CORBA ネームサーバー"],
  "Host": ["Host", "ホスト"],
  "Host:": ["Host:", "デプロイメント先："],
  "Executable": ["Executable", "実行ファイル"],
  "Working Directory": ["Working Directory", "作業ディレクトリ"],
  "Arguments": ["Arguments", "引数"],
  "Environment": ["Environment", "環境変数"],
  "カタログに起動可能な実行ファイルの登録がありません。": ["No runnable executable is registered in the catalog.", "カタログに起動可能な実行ファイルの登録がありません。"],
  "カタログの ROS 2 パラメーター": ["ROS 2 catalog parameters", "カタログの ROS 2 パラメーター"],
  "型と既定値の参照欄です。上書きする値は下の Configuration に追加します。": ["These are reference types and defaults. Add overrides in Configuration below.", "型と既定値の参照欄です。上書きする値は下の Configuration に追加します。"],
  "名前": ["Name", "名前"],
  "型": ["Type", "型"],
  "既定値": ["Default", "既定値"],
  "Add Configuration Parameter": ["Add Configuration Parameter", "設定パラメーターを追加"],
  "+ Configuration": ["+ Configuration", "+ 設定を追加"],
  "Configuration parameterはありません。": ["There are no configuration parameters.", "設定パラメーターはありません。"],
  "Parameter Name": ["Parameter Name", "パラメーター名"],
  "Configuration Parameter": ["Configuration Parameter", "設定パラメーター"],
  "Details": ["Details", "詳細"],
  "Edit": ["Edit", "編集"],
  "Data Type": ["Data Type", "データ型"],
  "Widget": ["Widget", "入力形式"],
  "Step": ["Step", "刻み幅"],
  "Parameter Documentation": ["Parameter Documentation", "パラメーターの説明"],
  "Configuration削除": ["Delete configuration", "設定を削除"],
  "IDL files (Reload)": ["IDL files (Reload)", "IDL ファイルを再読み込み"],
  "Add Port": ["Add Port", "ポートを追加"],
  "+ InPort": ["+ InPort", "+ 入力ポート"],
  "+ OutPort": ["+ OutPort", "+ 出力ポート"],
  "+ ServicePort": ["+ ServicePort", "+ サービスポート"],
  "Port Name": ["Port Name", "ポート名"],
  "型を選択または入力": ["Select or enter a type", "型を選択または入力"],
  "IDL File": ["IDL File", "IDL ファイル"],
  "Position": ["Position", "位置"],
  "Port Documentation": ["Port Documentation", "ポートの説明"],
  "Channel ID": ["Channel ID", "チャンネル ID"],
  "未指定": ["Unspecified", "未指定"],
  "Direction:": ["Direction:", "方向："],
  "Interface Kind": ["Interface Kind", "インターフェース種別"],
  "Select kind": ["Select kind", "種別を選択"],
  "Service": ["Service", "サービス"],
  "Action": ["Action", "アクション"],
  "Service Interfaces": ["Service Interfaces", "サービスインターフェース"],
  "+ Interface": ["+ Interface", "+ インターフェース"],
  "Interface未設定": ["No interface configured", "インターフェース未設定"],
  "Interface Name": ["Interface Name", "インターフェース名"],
  "Interface Type": ["Interface Type", "インターフェース型"],
  "IDL Interface": ["IDL Interface", "IDL インターフェース"],
  "Polarity": ["Polarity", "提供・利用"],
  "Interface Documentation": ["Interface Documentation", "インターフェースの説明"],
  "Interface削除": ["Delete interface", "インターフェースを削除"],
  "Port削除": ["Delete port", "ポートを削除"],
  "AI Implementation Instructions": ["AI Implementation Instructions", "エージェント向け実装指示"],
  "Summary": ["Summary", "概要"],
  "Requirements": ["Requirements", "要件"],
  "Constraints": ["Constraints", "制約"],
  "Notes": ["Notes", "補足"],
  "モジュールを選択": ["Select a module", "モジュールを選択"],
  "カタログの基本情報だけで追加": ["Add using catalog metadata only", "カタログの基本情報だけで追加"],
  "モジュール種別": ["Module kind", "モジュール種別"],
  "すべて": ["All", "すべて"],
  "ROS 2 ノード": ["ROS 2 Node", "ROS 2 ノード"],
  "箱庭アセット": ["Hakoniwa Asset", "箱庭アセット"],
  "モジュール候補を絞り込む": ["Filter modules", "モジュール候補を絞り込む"],
  "モジュール名・パッケージ名": ["Module or package name", "モジュール名・パッケージ名"],
  "条件に一致するモジュールがありません。": ["No modules match the filters.", "条件に一致するモジュールがありません。"],
  "Data:": ["Data:", "データ："],
  "Service:": ["Service:", "サービス："],
  "Container Settings JSON": ["Container Settings JSON", "コンテナ設定 JSON"],
  "Overview": ["Overview", "概要"],
  "Target List": ["Target List", "ターゲット一覧"],
  "Middleware": ["Middleware", "ミドルウェア"],
  "Version": ["Version", "バージョン"],
  "OS Version": ["OS Version", "OS バージョン"],
  "Add Target": ["Add Target", "ターゲットを追加"],
  "Delete Target": ["Delete Target", "ターゲットを削除"],
  "Workspace": ["Workspace", "作業領域"],
  "Language": ["Language", "言語"],
  "Functional Modules": ["Functional Modules", "機能モジュール"],
  "Libraries": ["Libraries", "ライブラリ"],
  "Delete": ["Delete", "削除"],
  "Add Library": ["Add Library", "ライブラリを追加"],
  "Repositories": ["Repositories", "リポジトリ"],
  "Branch": ["Branch", "ブランチ"],
  "Add Repository": ["Add Repository", "リポジトリを追加"],
  "Actions": ["Actions", "操作"],
  "Data Ports": ["Data Ports", "データポート"],
  "Service Ports": ["Service Ports", "サービスポート"],
  "Search Data Types": ["Search Data Types", "データ型を検索"],
  "未設定": ["Not set", "未設定"],
  "Basic Profile": ["Basic Profile", "基本プロファイル"],
  "Category *": ["Category *", "カテゴリ *"],
  "Component Type": ["Component Type", "コンポーネント種別"],
  "Activity Type": ["Activity Type", "アクティビティ種別"],
  "Execution Context": ["Execution Context", "実行コンテキスト"],
  "Generation Language": ["Generation Language", "生成言語"],
  "Activity": ["Activity", "アクティビティ"],
  "Callback": ["Callback", "コールバック"],
  "Activity Name": ["Activity Name", "アクティビティ名"],
  "Generate": ["Generate", "生成"],
  "Use FSM": ["Use FSM", "FSM を使用"],
  "FSM Type": ["FSM Type", "FSM の種別"],
  "New SCXML": ["New SCXML", "SCXML を新規作成"],
  "Import SCXML": ["Import SCXML", "SCXML を読み込む"],
  "Events": ["Events", "イベント"],
  "Documentation": ["Documentation", "ドキュメント"],
  "Update": ["Update", "更新"],
  "Open XML": ["Open XML", "XML を開く"],
  "Download RTC.xml": ["Download RTC.xml", "RTC.xml をダウンロード"],
  "Module Overview": ["Module Overview", "モジュールの概要"],
  "Version *": ["Version *", "バージョン *"],
  "Vendor *": ["Vendor *", "提供元 *"],
  "Maximum Instances": ["Maximum Instances", "最大インスタンス数"],
  "Execution Rate (Hz)": ["Execution Rate (Hz)", "実行周期 (Hz)"],
  "RTC Type": ["RTC Type", "RTC 種別"],
  "Input / Output": ["Input / Output", "入出力"],
  "Algorithm": ["Algorithm", "アルゴリズム"],
  "References": ["References", "参照"],
  "Author / Contact": ["Author / Contact", "著者・連絡先"],
  "License / Terms": ["License / Terms", "ライセンス・条件"],
  "OpenRTM サンプル": ["OpenRTM samples", "OpenRTM サンプル"],
  "カタログ取得中…": ["Loading catalogs…", "カタログ取得中…"],
  "カタログ読込（RTC・OpenRTM サンプル・箱庭・ROS 2）": ["Load catalogs (RTC, OpenRTM samples, Hakoniwa, ROS 2)", "カタログ読込（RTC・OpenRTM サンプル・箱庭・ROS 2）"],
  "RTC.xml URL がありません。": ["No RTC.xml URL is available.", "RTC.xml URL がありません。"],
  "JSONを読み込みました。": ["JSON imported.", "JSON を読み込みました。"],
  "システム構成を保存しました。": ["System design saved.", "システム構成を保存しました。"],
  "保存に失敗しました。": ["Failed to save the design.", "保存に失敗しました。"],
  "このRTCで実装する処理の概要を記述します。": ["Describe what this module does.", "このRTCで実装する処理の概要を記述します。"],
  "実装しなければならない機能や動作を記述します。": ["Describe the required features and behavior.", "実装しなければならない機能や動作を記述します。"],
  "使用するライブラリ、変更してはいけないファイルなどの制約を記述します。": ["Describe constraints such as required libraries and files to preserve.", "使用するライブラリ、変更してはいけないファイルなどの制約を記述します。"],
  "生成AIに伝えておきたい補足情報を記述します。": ["Add information for the implementation agent.", "生成AIに伝えておきたい補足情報を記述します。"],
  "Invalid JSON": ["Invalid JSON", "JSON が不正です"],
  "Invalid node data": ["Invalid node data", "ノード情報が不正です"],
  "Invalid channelId": ["Invalid channelId", "チャンネル ID が不正です"],
  "JSON must contain components and edges arrays": ["JSON must contain components and edges arrays", "JSON に components と edges の配列が必要です"],
  "Disconnect ports before removing or renaming them in RTC.xml.": ["Disconnect ports before removing or renaming them in RTC.xml.", "RTC.xml でポートを削除・改名する前に接続を解除してください。"],
  "Invalid SCXML": ["Invalid SCXML", "SCXML が不正です"],
  "Invalid RTC Builder container settings.": ["Invalid RTC Builder container settings.", "RTC Builder のコンテナ設定が不正です。"],
  "Language / 言語": ["Language / 言語", "言語 / Language"]
};

const storageKey = 'rtsystemdesigner.language';
const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
  t: (label: string) => string;
}>({ language: 'en', setLanguage: () => {}, t: label => labels[label]?.[0] ?? label });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const requested = new URLSearchParams(window.location.search).get('lang');
    if (requested === 'ja' || requested === 'en') return requested;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === 'en' || saved === 'ja') return saved;
    } catch {
      // Browser storage can be unavailable.
    }
    return navigator.language.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      // The language still applies to this page.
    }
  }, [language]);

  function setLanguage(next: Language) {
    setLanguageState(next);
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      window.history.replaceState(window.history.state, '', url);
    }
  }

  return <LanguageContext.Provider value={{
    language, setLanguage, t: label => labels[label]?.[language === 'ja' ? 1 : 0] ?? label,
  }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

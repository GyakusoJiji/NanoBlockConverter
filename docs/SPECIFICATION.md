# NanoBlockConverter 技術・機能仕様書

最終更新日: 2026-12-03

---

## 1. 概要・目的

**NanoBlockConverter** は、STL / 3MF 形式の 3D モデルまたは内蔵サンプルモデルを読み込み、Kawada 公式ナノブロック（nano block）規格に準拠した **物理的に組立可能なブロックモデル** へ自動変換・3D 微調整・組立説明書エクスポートを行うクライアントサイド完結型 Web アプリケーションです。

### 技術スタック

| 分類 | ライブラリ / ツール | バージョン / 用途 |
| :--- | :--- | :--- |
| UI フレームワーク | React / React DOM | `^18.3.1` |
| 言語・型検査 | TypeScript | `^5.6.0` (`tsc --noEmit`) |
| ビルドツール | Vite | `^6.0.0` |
| 3D 描画 | Three.js | `^0.170.0` (WebGL + OrbitControls + InstancedMesh) |
| 3MF 解析 | `fflate` / `fast-xml-parser` | ZIP 展開・3D Manufacturing Format XML パース |
| アイコン | `lucide-react` | `^0.460.0` |
| テスト | Vitest | `^2.1.0` |

### npm スクリプト

| コマンド | 説明 |
| :--- | :--- |
| `npm run dev` | 開発サーバー起動 (`vite`) |
| `npm run build` | 型チェック＋本番ビルド (`tsc --noEmit && vite build`) |
| `npm run preview` | ビルド成果物のローカルプレビュー (`vite preview`) |
| `npm test` | ユニットテスト実行 (`vitest run`) |

---

## 2. アーキテクチャ・ディレクトリ構成

### 処理パイプライン

```mermaid
flowchart LR
  Input["3Dモデル入力 (.stl / .3mf / サンプル)"] --> Edit["メッシュ編集 (スケール・回転・簡素化・クロップ)"]
  Edit --> Voxel["異方性ボクセル化 4.0×3.2×4.0mm + 色量子化 + 中空化 + 最小サポート事前配置"]
  Voxel --> Solver["ブロックソルバー (互い違い結合・サポート最小化最適化・天面仕上げ)"]
  Solver --> Audit["物理組立性検証 (衝突 / 宙浮き / 支持 / 連結 / 片持ち / 細接合)"]
  Audit --> BrickEdit["Stage 3: 3D ブロック微調整"]
  Audit --> Export["Stage 4: 組立アニメーション・BOM CSV / HTML説明書 / JSON / WebM動画"]
  BrickEdit --> Audit
```

### ディレクトリ構成

| パス | 主な役割 |
| :--- | :--- |
| `public/favicon.ico` | 32×32 白背景・赤色 2×2 ブロック ICO アイコン |
| `src/App.tsx` | 4ステージ状態管理、履歴 (Undo/Redo)、ショートカット、変換パイプライン統合 |
| `src/components/HeaderBar.tsx` | プロジェクトメニュー（サンプル4種・JSON読込/保存）、ステージタブ、パーツ図鑑、日英トグル |
| `src/components/ModelEditorPanel.tsx` | Stage 1: モデル情報、カラー割当、サイズ、回転/反転、簡素化/クロップ |
| `src/components/ConvertPanel.tsx` | Stage 2: パレット、ベースプレート、中空化、パーツ種別、詳細設定（サポート最小化等） |
| `src/components/BrickEditorPanel.tsx` | Stage 3: 3ゾーン微調整UI（ツールバー・選択ブロック編集・レイヤースライサー） |
| `src/components/AssemblyPanel.tsx` | Stage 4: ステップ粒度、アニメーション再生、CSV / HTML / 動画エクスポート |
| `src/components/BuildabilityAuditDrawer.tsx` | 画面下部ドロワー: 組立性スコア、問題種別ごとのハイライト選択 |
| `src/components/Viewport3D.tsx` | Three.js 3Dビューポート（カメラプリセット、レイキャスト配置、3Dドラッグ移動、黄色選択枠） |
| `src/components/PartsCatalogModal.tsx` | Kawada パーツ・カラー図鑑モーダル |
| `src/components/PartThumbnail.tsx` | SVG アイソメトリックパーツサムネイル |
| `src/core/nanoblock/constants.ts` | Kawada 物理寸法定数・グリッド上限 |
| `src/core/nanoblock/catalog.ts` | 全23パーツ定義・回転仕様・占有セル/ポッチ計算 |
| `src/core/nanoblock/colors.ts` | 全33色パレット定義・CIE L\*a\*b\* 最近傍色マッチング |
| `src/core/importers/` | STL (`stlParser.ts`), 3MF (`threemfParser.ts`), サンプル4種 (`sampleModels.ts`) |
| `src/core/mesh/meshTransform.ts` | 変換行列、頂点クラスタリング簡素化、Yクロップ、自動接地 |
| `src/core/solver/voxelizer.ts` | 異方性ボクセル化・内部充填・中空化・Step 8 最小サポート生成 |
| `src/core/solver/brickSolver.ts` | 階層タイリング、サポート最小化 (`pruneRedundantSupportBricks`)、天面装飾、単層最適化 |
| `src/core/solver/brickEditorOps.ts` | 干渉自動置換配置・移動、1×1分割、複製・スマートペースト、全干渉解消 |
| `src/core/solver/buildability.ts` | 物理組立性検証・スコア算出 |
| `src/core/solver/assemblyPlanner.ts` | 下段からの組立ステップ生成 (`smart` / `brick` / `layer`) |
| `src/core/render/brickGeometries.ts` | 実物風中空底面＋ダブルリッジ (Double-Ridge) 3D ジオメトリ生成 |
| `src/core/render/brickSelectionOutline.ts` | L字コーナー対応 1ブロック単位外周エッジ抽出 |
| `src/core/export/` | BOM CSV・HTML組立説明書・JSON保存 (`bomExporter.ts`), 斜視SVG (`isometricSvg.ts`), 動画 (`videoExporter.ts`) |
| `src/i18n/` | 日英完全対称翻訳辞書 (`translations.ts`), Context (`I18nContext.tsx`), 型定義 (`types.ts`) |
| `src/core/__tests__/` | Vitest ユニットテスト群（7ファイル・35テスト） |

---

## 3. Kawada ナノブロック物理規格・カタログ仕様

### 3.1 物理定数 (`src/core/nanoblock/constants.ts`)

| 定数名 | 値 | 説明 |
| :--- | :--- | :--- |
| `STUD_PITCH_MM` | `4.0 mm` | ポッチ中心間隔（X/Z 水平ピッチ） |
| `LAYER_HEIGHT_MM` | `3.2 mm` | 1段分の積み高さ（縦横比 `5:4 = 1.25` の異方性ボクセル） |
| `STUD_DIAMETER_MM` | `2.4 mm` | 上面ポッチ直径 |
| `STUD_HEIGHT_MM` | `1.8 mm` | 上面ポッチ高さ（段高＋ポッチ = 総高 `5.0 mm`） |
| `BRICK_CLEARANCE_MM` | `0.14 mm` | 隣接ブロック間の視覚的目地インセット量（片側） |
| `STUD_RADIAL_SEGMENTS` | `16` | ポッチ円柱分割数 |
| `ROUND_RADIAL_SEGMENTS` | `24` | 丸ブロック円柱分割数 |
| `MAX_GRID_STUDS` | `48` | 最大グリッドサイズ（X/Z 上限 `48` ポッチ、Y 上限 `96` 段） |
| `DEFAULT_TARGET_STUDS` | `18` | デフォルト目標最大幅 |

### 3.2 対応パーツカタログ（全23種 / `src/core/nanoblock/catalog.ts`）

| カテゴリ | パーツID一覧 | 仕様・特記事項 |
| :--- | :--- | :--- |
| 基本 (`basic`) | `b1x1`, `b1x2`, `b1x3`, `b1x4`, `b1x6`, `b1x8`, `b2x2`, `b2x3`, `b2x4`, `b2x6`, `b2x8` | 全占有セル上にポッチあり（矩形 11 種） |
| コーナー (`corner`) | `c2x2_L` | 3セルL字型（4回転）、外周と内部の直交結合に使用 |
| 丸 (`round`) | `r1x1`, `r2x2` | 円柱形状、露出先端や円柱表現に使用 |
| スロープ (`slope`) | `s1x2`, `s2x2` | 高段側セルのみポッチあり、傾斜側面はポッチなし（上に積載不可） |
| フラット (`flat`) | `f1x1`, `f1x2`, `f1x4`, `f2x2`, `f2x4` | 上面ポッチなし（`studCells = []`）、厚さ `0.52 × LAYER_HEIGHT_MM` の最上面仕上げ |
| 特殊 (`special`) | `j1x2` | 1×2 ニコイチ（中央に 0.5 ポッチオフセットした 1 ポッチを配置） |

土台ベースプレートオプション (`BaseplateOption`):
- `none`: なし（モデル底面で自立）
- `10x10`: 10×10 ベースプレート (`40×40 mm`, ライトグレー)
- `20x20`: 20×20 ベースプレート (`80×80 mm`, ライトグレー)

### 3.3 公式カラーパレット（全33色 / `src/core/nanoblock/colors.ts`）

- **不透明 27 色**:
  - ベーシック (`starter` 12色): ホワイト、ブラック、ライトグレー、ダークグレー、ベージュ、レッド、オレンジ、ピンク、イエロー、グリーン、ブルー、ブラウン、キャメル（※コード定義上の `tier === 'starter'` 群）
  - スタンダード拡張 (`standard`): ウォームグレー、ダークレッド、マゼンタ、クロムイエロー、クリームイエロー、ダークグリーン、ライトグリーン、コバルトブルー、ダークブルー、パステルブルー、セルリアンブルー、パープル、ライトパープル、ゴールドブラウン
- **クリア 6 色 (`translucent: true`, `tier: 'clear'`)**: クリア (透明 `#DDF0FA`)、クリアブルー、クリアレッド、クリアオレンジ、クリアイエロー、クリアグリーン
- **プリセット 3 種**: `starter12` / `standard27`（不透明27色のみ） / `all33`（全33色）
- **色量子化**: 各入力色は CIE L\*a\*b\* (D65) 色空間へ変換し、ユークリッド距離最小の公式カラーへマッピングします。

---

## 4. 4ステージ UI ワークフロー仕様

### ヘッダー (`HeaderBar.tsx`)

1. **プロジェクトメニュー**: サンプルモデル読込（`shiba`: 柴犬 / `rocket`: スペースロケット / `pagoda`: 五重塔風タワー / `heart_trophy`: ハートトロフィー）、外部ファイル読込 (`.stl` / `.3mf` / `.json`)、プロジェクト JSON エクスポート。
2. **4ステージ切替タブ**:
   - `1. モデル読込・編集` → `2. ナノブロック変換` → `3. ブロック微調整` → `4. 組立ガイド・出力`
   - ステージ1から「`2. ナノブロック変換`」を押下時（または編集により `modelDirty === true` の状態で押下時）に自動変換 (`runConversion`) を実行します。
3. **パーツ図鑑モーダル** (`PartsCatalogModal.tsx`)・**表示言語単一トグル** (`Japanese` / `English`)。

### Stage 1: モデル読み込み・編集 (`ModelEditorPanel.tsx`)

- **対応入力**:
  - STL（Binary / ASCII 自動判別）
  - 3MF（`.3mf` ZIP 内 `.model` XML、`basematerials`・`colorgroup`・面ごとの `pid`/`p1` スロット色対応）
  - 画面へのファイルドラッグ＆ドロップ読込
- **編集機能**:
  - マテリアルスロットごとの色編集（クリックで3Dビューポート上をハイライト）
  - サイズ設定（目標最大ポッチ数、全体倍率 %、X/Y/Z 独立スケール）
  - 向き・回転（X/Y/Z 90°単位）、反転（X/Y/Z）、床面自動接地（`Min Y = 0`）
  - ワイヤーフレーム表示、メッシュ簡素化（頂点クラスタリング 4段階: なし/弱/中/強）、上下Yトリミング

### Stage 2: ナノブロック変換 (`ConvertPanel.tsx`)

- **基本設定**: カラーパレット (`starter12` / `standard27` / `all33`)、ベースプレート (`none` / `10x10` / `20x20`)、中空化モード (`solid` / `shell_2stud` / `smart_hollow`)。
- **使用パーツ種別**: L字コーナー (`useCornerBricks`)、スロープ (`useSlopes`)、丸 (`useRounds`)、フラット (`useFlats`)。
- **詳細設定（折りたたみアコーディオン）**:
  - `strictBuildability`: 実物組立性の厳格保証（宙浮きゼロ）
  - `supportMode`: オーバーハング補強方式（`clear_pillars`: 透明クリア柱 / `solid_match`: 本体同色 / `none`: 補強なし）
  - `minimizeSupports`: **透明サポートを最小化（実ブロック橋渡し優先）**（デフォルト `true`）
  - `internalColorBridging`: 内部カラー継ぎ目またぎ結合
  - `simplifyStrength`: ボクセル段階の形状簡素化強度 (`0` / `1` / `2`)
- **統計表示**: 総パーツ数、継ぎ目跨ぎ率、特殊パーツ数（スロープ/丸/フラット）、自動補強パーツ数、削減パーツ数/中空化セル数、組立性スコア。

### Stage 3: ブロック微調整 (`BrickEditorPanel.tsx`, `brickEditorOps.ts`, `Viewport3D.tsx`)

- **パネル3ゾーン構成**:
  - 上部固定ツールバー: Undo / Redo / リセット、5ツール（選択 / 追加 / ペイント / スポイト / 削除）、自動置換トグル、全干渉解消ボタン。
  - 中央コンテキスト編集＋パーツ/カラータブ:
    - 選択中のブロック情報（座標・段・回転角）、クイックサイズ変換 (`getQuickVariantPartIds`)、90°回転、選択中パーツの形状・色リアルタイム変更、複製、コピー/貼り付け、1×1分解 (`splitBrickTo1x1`)、X/Y/Z 位置微調整。
    - 形状 (`Shape`) / カラー (`Color`) タブ切替。
  - 下部固定セクション: レイヤースライサー、X線モード（組立問題箇所の可視化）、現在の段の一括最適化 (`retileSingleLayer`)。
- **干渉自動置換 (`autoReplaceInterference`)**:
  - ブロック配置・形状変更・サイズ変更・移動・ペースト時に干渉する既存ブロックを検出し、干渉セル以外に残る部分があれば最小個数の矩形ブロックへ自動で分割・再充填して差し替え（部分残存しない場合は削除）、衝突 `0` を保ちます (`upsertBrickWithAutoResolve`, `updateBrickWithAutoResolve`, `moveBrickWithAutoResolve`)。
- **1ブロック単位の黄色選択フレーム (`brickSelectionOutline.ts`)**:
  - 選択中ブロックの占有セル形状（`c2x2_L` 等を含む）から正確な外周エッジと角頂点を抽出し、太さ `0.28 mm` の3D黄色枠線＋透過ライン＋ハイライトティントを表示します。
- **ドラッグ＆ドロップ／3Dキャンバス上ドラッグ移動**:
  - 左ペインのパーツチップまたはクリップボードバーを3Dキャンバスへドラッグ＆ドロップすると、レイキャスト位置にリアルタイムスナップゴースト（青＝自動置換予定 / 緑＝空地配置 / 赤＝配置不可）を表示し離すと配置します。
  - 選択中のブロック（黄色枠）または `Shift+ドラッグ` による任意ブロックの3Dキャンバス上での直接移動に対応（自身を除外したレイキャスト＋干渉自動置換適用）。
- **キーボードショートカット**:
  - `Ctrl+Z` / `Ctrl+Shift+Z` (`Ctrl+Y`): 元に戻す / やり直す
  - `Ctrl+C` / `Ctrl+V`: 選択ブロックをコピー / 貼り付け（スマート隣接位置への自動配置＋ツールバー配置連携）
  - `R`: 回転 90°（選択中は対象ブロック、追加モード中は配置予定向き）
  - `Delete` / `Backspace`: 選択ブロック削除

### Stage 4: 組立ガイド・出力 (`AssemblyPanel.tsx`, `bomExporter.ts`, `videoExporter.ts`)

- **再生制御**: ステップ粒度 3 種 (`smart`: 最大4個グルーピング / `brick`: 1個ずつ / `layer`: 1段一括)、再生速度 (`0.5x`〜`4x`)、未配置ゴースト透過調整、前段減光、ターンテーブル回転 (`Space` で再生/一時停止)。
- **エクスポート**:
  - **パーツ表 CSV**: 日英対応ヘッダ、通称・カラーコード・クリア判定・数量・ベースプレート含む BOM。
  - **HTML 組立説明書**: 印刷対応のスタンドアロン HTML。BOM テーブル（斜視 SVG サムネイル＋チェックボックス）および各ステップの斜視図 SVG（赤枠ハイライト・配置矢印・ベースプレート描画）。
  - **プロジェクト JSON (`version: 1`)**: `modelName`, `baseplate`, `bricks` を保存・復元。
  - **組立動画 (WebM)**: `MediaRecorder` による 720p (`1280×720`) / 1080p (`1920×1080`) 30fps オフラインレンダリング書き出し。

---

## 5. 変換・最適化アルゴリズム仕様

### 5.1 異方性ボクセル化 (`src/core/solver/voxelizer.ts`)

1. メッシュのバウンディングボックスを `STUD_PITCH_MM (4.0mm) × LAYER_HEIGHT_MM (3.2mm) × STUD_PITCH_MM (4.0mm)` の異方性セルへ量子化。
2. 表面三角形とボクセル中心との距離判定による表面ラスタライズ＆法線蓄積。
3. 3D パディング外部フラッドフィルによる中実内部充填（非水密メッシュ向け X/Y/Z ブラケットフォールバックあり）。
4. 表面から内部へのマルチソース BFS 色伝播。
5. `simplifyStrength` (`0`/`1`/`2`) に応じた孤立ボクセル除去・凹み平滑化。
6. 中空化（`shell_2stud`: 6ピッチごとの内部リブを残し外殻2ポッチ厚で中空化 / `smart_hollow`: 表面色境界と段差支持用の裏打ちボクセルを保護しつつ内部除去）。
7. 最下段の `y = 0` 接地シフト。
8. **Step 8 事前サポート配置**: 下段から上段へスキャンし、連結成分ごとの支えと張り出し距離を解析してサポートを配置（`minimizeSupports` 有効時は後述の最小化戦略を適用）。

### 5.2 透明サポート最小化最適化 (`minimizeSupports`)

クリア補強ブロック（`isAutoSupport`）の使用を極力抑えつつ物理的組立性を厳格に保証するため、ボクセル化とソルバーの両段階で最適化を行います。

1. **ボクセル段階 (`voxelizer.ts` Step 8)**:
   - `updateInteriorFlags()` において、サポートボクセル自身およびサポート隣接は内部扱いとしない。
   - **直接橋渡し可能判定 (`isDirectlyBrickBridgeable`)**: 最短支持距離 `<= 2`、または 4 方向いずれか最大 4 ポッチ以内に色互換（同色または `internalColorBridging` による内部経由）の支持済みセルが存在する場合、後続の実ブロックで直接跨ぎ支持可能と判断し、事前クリア支柱を置かない。
   - **最短ドロップ・上部ブラケット優先**: 宙浮き島や橋渡し不能な張り出しへサポートを置く際は、無条件に床 (`y = 0`) まで落とす代わりに、
     - 真下に実モデルが存在して落下段数が最小となるセルを優先（`measureDropCost`）
     - 落下段数 `>= 3` の場合は 1 段下の隣接既存ブロックから横へ伸ばす **`1×2` ブラケット**、落下段数 `>= 5` の場合は **`1×4` ブラケット**（`findShortBracketSupport`）で代替できる場合は縦柱を立てない。
   - 広い宙浮き島でも到達不能セルが残る場合のみ追加サポートを挿入し、一律の2本目支柱生成を廃止。

2. **ソルバー段階 (`brickSolver.ts`)**:
   - **実ポッチ分離評価 (`placedRealStudOwner`)**: 下段にある非サポート（モデル本体）ブロックのポッチを別途管理し、実ポッチ上での自己安定性（支持率 `>= 0.49` または 2 セル以下、かつ重心張り出し `<= 1.05`）を満たす橋渡し候補に加点し、サポートのみに依存する配置へは `-55` ペナルティを付与。
   - **広張り出し先読み順序 (`Pass 1A` の `useLongBridgeOrder`)**: 段内に `distFromReal >= 3` の広い張り出し、または下段にサポートが存在する場合のみ、最も遠い先端・角（`distFromReal` 降順、隣接次数昇順）から順にロングブロックで橋渡しし、内側セルがアンカーポッチを先に消費して先端を孤立させる問題を防止。あわせて隣接未配置セルの到達経路を断ち切る配置に `-120` の分断ペナルティを適用。
   - **事後物理検証付きサポート削減 (`pruneRedundantSupportBricks`)**: `validateBuildability` により衝突・宙浮き・未支持ゼロ、連結成分数不変、不安定片持ち悪化なしを保証しながら以下を順次実施。
     - **Step A**: 連結サポートクラスタ単位の削除検証
     - **Step B**: 上段から下段へ個別の `isAutoSupport` ブロック削除検証
     - **Step C**: 残存サポート上の段を対象に実ポッチ優先の局所再タイリング (`rebridgeLayerIgnoringSupports`) を行った上でクラスタ/個別削除を再検証し、サポート総数が厳密に減る場合のみ採用
     - **Step D**: 高さ 3 段以上の `1×1` クリア縦柱を、最上段で隣接実ポッチへ架橋する 1 個の `1×2` サポートブラケットへ置換

### 5.3 物理組立性検証 (`src/core/solver/buildability.ts`)

`validateBuildability(bricks, baseplate)` が全ブロックを検証し、以下を判定します。

| 検証項目 | 条件 / しきい値 | 扱い (`isBuildable` への影響) |
| :--- | :--- | :--- |
| 衝突 (`collision`) | 同一セル `(x, y, z)` に複数ブロック | エラー (`isBuildable = false`) |
| 未支持 (`unsupported`) | `y > 0` で直下 `(x, y-1, z)` にポッチ（フラット・スロープ傾斜側・ニコイチは不可）が 1 つもない | エラー (`isBuildable = false`) |
| 宙浮き (`floating`) | `y = 0`（ベースプレート有効時はベースプレート範囲内で接地ブロック間を連結）からの BFS で非到達 | エラー (`isBuildable = false`) |
| 複数独立塊 (`multiple_bases`) | 連結成分数 `disconnectedComponentCount > 1` | `baseplate === 'none'` 時はエラー (`isBuildable = false`) |
| 不安定片持ち (`cantilever`) | `(supportFraction < 0.49 && cells >= 3)` または重心張り出し `overhangDistX / Z > 1.05` ポッチ | 警告 |
| 1ポッチ細接合 (`weak_joint`) | 上下を単一ポッチのみで繋ぐ関節ブロック | 警告 |

---

## 6. 3D レンダリング・実物風ジオメトリ仕様 (`brickGeometries.ts`, `Viewport3D.tsx`)

### 6.1 実物風中空底面＋ダブルリッジ (Double-Ridge)

ブロック底面を忠実な Kawada ナノブロック構造で生成します。

| 構造パラメータ | 寸法値 | 対象形状 |
| :--- | :--- | :--- |
| `WALL_THICKNESS_MM` | `0.52 mm` | 全周外殻スカート壁厚 |
| `TOP_CAP_MM` | `0.65 mm` | 通常・丸・L字ブロック天板厚 |
| `FLAT_CAP_MM` | `0.45 mm` | フラットタイル天板厚 |
| `RIDGE_HALF_OFFSET_MM` | `0.36 mm` | ポッチ境界線からのダブルリッジ片側オフセット |
| `RIDGE_THICKNESS_MM` | `0.22 mm` | 内部ダブルリッジリブ厚 |
| `RIDGE_Y_BOT_X / Z` | `0.12 / 0.14 mm` | 交差リブのZファイティング回避用下端高さ |

- **矩形・フラット**: 閉じた4面外殻スカート＋上面キャップ＋全ポッチ境界への X/Z ダブルリッジリブ。
- **丸 (`r1x1` / `r2x2`)**: 中空円筒リング壁＋天板円盤＋（`r2x2` では円筒内径に合わせてクリッピングしたX/Zダブルリッジ）。
- **L字コーナー (`c2x2_L`)**: 外周境界線分を抽出し、L字型周回スカート壁＋角部結合＋直交エッジのダブルリッジを生成。
- **スロープ (`s1x2` / `s2x2`)**: 高段側は中空スカート構造を持ち、傾斜側へ向かって滑らかなウェッジ面を生成。

### 6.2 ライティング仕様

- `HemisphereLight`（空 `#e2e8f0` / 地面 `#949494` / 強度 `0.9`）
- 上方スタジオ光3灯（`keyLight` 強度 `1.65` シャドウ付、`fillLight` `0.65`、`rimLight` `0.4`）
- 下方補助光 (`underLight`, 白色 `#ffffff`, 強度 `0.85`, 座標 `(-35, -140, 45)`) により、ブロック底面が黒く潰れず本体色の濃い陰影と中空リブ構造が視認できます。

---

## 7. 国際化・品質保証テスト

### 7.1 国際化 (`src/i18n/`)

- `I18nContext.tsx` により `ja`（初期値）と `en` を即時切替可能。
- UI テキスト、パーツ図鑑、サンプルモデル名、STL/3MF パースエラー、組立性検証メッセージ、BOM CSV、HTML 組立説明書まで全面的にバイリンガル対応。

### 7.2 ユニットテスト (`src/core/__tests__/`)

`vitest run` により全 7 ファイル・35 テストが自動検証されます。

| テストファイル | 検証内容 |
| :--- | :--- |
| `solverAndBuildability.test.ts` | 異方性ボクセル比率、サンプル4種の物理組立性＆組立計画、`shell_2stud`/`smart_hollow` 部品削減、単層最適化、T字張り出し・棚上宙浮き・サンプル4種のサポート最小化保証 |
| `brickEditorOps.test.ts` | 干渉自動置換配置/移動/形状更新、1×1分解、スマート複製・ペースト、全干渉解消 |
| `brickGeometries.test.ts` | 全23パーツ×有効回転の有限バウンディング・中空底面天井形成検証 |
| `brickSelectionOutline.test.ts` | 矩形および `c2x2_L` の1ブロック外周エッジ・頂点抽出検証 |
| `importers.test.ts` | ASCII STL・最小 3MF パース・サンプルモデル境界検証 |
| `htmlInstructions.test.ts` | 合計/ステップ斜視図 SVG 入り HTML 組立説明書の生成検証 |
| `i18n.test.ts` | `ja` / `en` 辞書キー構造一致・パーツ名/色名・ビルド検証・HTML説明書の日英出力検証 |

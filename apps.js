/* MORK STUDIO のアプリ一覧（トップページのカードはここから作る）
   新しいアプリは、この配列に 1 件足すだけで載ります。並びは自動で新しい順。

   id        : 英小文字。サポートページのフォルダ名と同じにする（例 "ekikan" → ekikan/）
   name      : アプリ名
   genre     : ジャンル（App Store のカテゴリ）
   catch     : 一言（30 字くらいまで）
   platforms : 出している（出す予定の）プラットフォーム ["ios"] / ["ios", "android"]
   status    : "released"（公開中） / "soon"（近日公開）
   released  : 公開日 "YYYY-MM-DD"。近日公開は null（いちばん上に並ぶ）
   appStore  : App Store の URL。近日公開は null
   googlePlay: Google Play の URL（Android 版を出したら足す。無ければ省略）
   icon      : アイコン画像のパス。まだ無ければ null（アプリ名の頭文字の仮アイコンになる）
   privacy   : プライバシーポリシーの場所（省略時は <id>/privacy.html）
   page      : false なら「くわしく見る」の頁がまだ無い（ボタンとフッターのリンクを出さない）
   last      : true なら、並びを一番下にする
   color     : カードに少しだけ使うアプリの色（白い文字が 4.5:1 以上で読める濃さにする） */
window.MORK_APPS = [
  {
    id: "kyuryobi",
    name: "お店の給料日",
    genre: "ビジネス",
    catch: "日数と時間を入れるだけ。小さなお店の給与明細を作るアプリ。",
    platforms: ["ios"],
    status: "released",
    released: "2027-01-01",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6853824933?pt=129773337&ct=site&mt=8",
    icon: "assets/kyuryobi-icon.jpg",
    color: "#0f6b4a"
  },
  {
    id: "salonkarte",
    name: "ひとりサロンカルテ",
    genre: "ビジネス",
    catch: "前回の内容が、すぐわかる。ひとりのサロンの顧客管理・予約・売上。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-31",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6852946357?pt=129773337&ct=site&mt=8",
    icon: "assets/salonkarte-icon.jpg",
    privacy: "salonkarte/privacy/",
    color: "#1f5c4a"
  },
  {
    id: "invoice",
    name: "ミツモリン",
    genre: "ビジネス",
    catch: "見積書も請求書も、スマホで作る。月額料金なしの買い切り。",
    platforms: ["ios"],
    status: "soon",
    released: null,
    appStore: null,
    icon: "assets/invoice-icon.jpg",
    color: "#24406b"
  },
  {
    id: "iryohi",
    name: "医療費しまっとこ",
    genre: "ファイナンス",
    catch: "医療費の領収書を、撮ってためておく。医療費控除のための記録アプリ。",
    platforms: ["ios"],
    status: "soon",
    released: null,
    appStore: null,
    icon: "assets/iryohi-icon.jpg",
    color: "#4b2e6b"
  },
  {
    id: "kuruhon",
    name: "くるまのホンネ",
    genre: "ライフスタイル",
    catch: "人ではなく、クルマをフォローするSNS。実燃費・車検代・値引きのホンネが、持ち主の数字で分かる。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-29",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6852350878?pt=129773337&ct=site&mt=8",
    icon: "assets/kuruhon-icon.jpg",
    privacy: "https://kuruhon.kaumaenavi.com/privacy/",
    color: "#8a5a00"
  },
  {
    id: "yomiage",
    name: "キクヨミ",
    genre: "ブック",
    catch: "PDF・EPUB・Web ページを、声で読み上げる。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-28",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6852162355?pt=129773337&ct=site&mt=8",
    icon: "assets/kikuyomi-icon.jpg",
    color: "#24305a"
  },
  {
    id: "pontabi-us",
    name: "Stampmates",
    genre: "旅行",
    catch: "ポン旅の北米版。通ったアメリカの郡が、地図にぬられていく。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-21",
    appStore: "https://apps.apple.com/us/app/apple-store/id6848287830?pt=129773337&ct=site&mt=8",
    icon: "assets/stampmates-icon.jpg",
    privacy: "pontabi-us/privacy/",
    color: "#2d4a7c"
  },
  {
    id: "miharu",
    name: "居眠りミハル",
    genre: "ナビゲーション",
    catch: "スマホホルダーに置くだけ。運転中の眠気を、声でお知らせ。",
    platforms: ["ios"],
    status: "soon",
    released: null,
    appStore: null,
    icon: "assets/miharu-icon.png",
    color: "#5b4a9c"
  },
  {
    id: "pontabi",
    name: "ポン旅 - 旅の超スタンプ帳",
    genre: "旅行",
    catch: "町を回ってスタンプ集め。日本地図が、自分の領地で埋まっていく。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-08",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6843644757?pt=129773337&ct=site&mt=8",
    icon: "assets/pontabi-icon.png",
    privacy: "pontabi/privacy/",
    color: "#1f3766"
  },
  {
    id: "nippo",
    name: "てくてく営業日報",
    genre: "ビジネス",
    catch: "予定と移動から、日報の下書き。見て直して、いつもの送り先へ送るだけ。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-02",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6841345499?pt=129773337&ct=site&mt=8",
    icon: "assets/nippo-icon.png",
    color: "#1f7a57"
  },
  {
    id: "railnap",
    name: "Railnap",
    genre: "ナビゲーション",
    catch: "駅間アラームの国際版。降りる駅の手前で、イヤホンにだけアラーム。",
    platforms: ["ios"],
    status: "released",
    released: "2026-11-24",
    appStore: "https://apps.apple.com/us/app/apple-store/id6837707874?pt=129773337&ct=site&mt=8",
    icon: "promo/railnap.png",
    color: "#3f5f86"
  },
  {
    id: "mizutama",
    name: "みずたまタウン",
    genre: "ゲーム",
    catch: "水風船を割って、しずくを連鎖。ひからびた町に水を戻すパズル。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-14",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6837160341?pt=129773337&ct=site&mt=8",
    icon: "assets/mizutama-icon.jpg",
    color: "#2f6fa8"
  },
  {
    id: "moripa",
    name: "もりもりパーティーゲーム",
    genre: "ゲーム",
    catch: "ネットなしで、目の前のみんなの iPhone をつないで遊ぶパーティーゲーム集。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-04",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6842237376?pt=129773337&ct=site&mt=8",
    icon: "assets/moripa-icon.png",
    color: "#5b2fb0"
  },
  {
    id: "remindbox",
    name: "RemindBox",
    genre: "仕事効率化",
    catch: "撮るだけで、忘れない。写真から日付を読み取って、その日にお知らせ。",
    platforms: ["ios"],
    status: "released",
    released: "2026-12-10",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6839297283?pt=129773337&ct=site&mt=8",
    icon: "assets/remindbox-icon.png",
    color: "#1f6b4f"
  },
  {
    id: "ekikan",
    name: "駅間アラーム",
    genre: "ナビゲーション",
    catch: "降りる駅の手前で、イヤホンにだけアラーム。電車の寝過ごしを防ぎます。",
    platforms: ["ios"],
    status: "released",
    released: "2026-11-17",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6833436198?pt=129773337&ct=site&mt=8",
    icon: "assets/ekikan-icon.png",
    color: "#3f766d"
  },
  {
    id: "tekuteku",
    name: "てくてくダイヤリー",
    genre: "ライフスタイル",
    catch: "歩いた歩数と行った場所が、カレンダーと日記に自動で残ります。",
    platforms: ["ios"],
    status: "released",
    released: "2026-11-13",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6834400667?pt=129773337&ct=site&mt=8",
    icon: "assets/tekuteku-icon.jpg",
    color: "#23855c"
  },
  {
    id: "boomole",
    name: "発破職人ブーモル",
    genre: "ゲーム",
    catch: "ビルのどこに爆弾を仕掛ければ、まっすぐ崩れる？ 物理で崩れる爆破解体パズル。",
    platforms: ["ios"],
    status: "released",
    released: "2026-11-11",
    appStore: "https://apps.apple.com/jp/app/apple-store/id6832903245?pt=129773337&ct=site&mt=8",
    icon: "assets/boomole-icon.jpg",
    color: "#1e5ae6"
  }
];

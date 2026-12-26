// 網站設定。以後要改「哪一頁給誰看」，只改這個檔案，不用重做網站。
//
// where：'company'＝只有公司版看得到；'both'＝公司版和外網版都看得到
// view ：哪些職級看得到這一頁（head＝全部門，section＝Section 主管，supervisor＝組長）
// ready：false＝先留位置，還沒做
//
// 注意：這裡只控制畫面。打卡和拜訪資料由後台依登入的人給，看不到別組的。
window.PORTAL_SETTINGS = {
  version: '0.3',
  // 打卡後台：現有 Live board 測試版的後台（讀正式的拜訪紀錄，只讀）
  api: 'https://script.google.com/macros/s/AKfycbx0fJa9j0Oi5UEFMh7y_bWrK1bncsc4UiQ4YLtZcGYD5dAF-04nn5KyqWZza0CCIEz5Yg/exec',
  // 核准用的後台：正式打卡系統（和手機 Portal 同一個）。這裡按下去就是真的，會通知業務員
  approvalsApi: 'https://script.google.com/macros/s/AKfycbyuLbLpNabFk1ReknBISFofj2sHJfBrY26fcHpUv35qt4h2L3f2Cup45XWXaMQkhPKAiQ/exec',
  firstDay: '2026-12-11',   // 打卡正式開始日
  startPage: 'home',
  idleHours: 3,             // 幾小時沒有操作就自動登出（關掉瀏覽器也會登出）
  pages: [
    { id: 'home', name: 'Home', where: 'both', view: ['head', 'section', 'supervisor'], ready: true },
    { id: 'leaders', name: 'Leaders', where: 'both', view: ['head', 'section'], ready: true },
    { id: 'sales', name: 'Sales', where: 'both', view: ['head', 'section', 'supervisor'], ready: true },
    { id: 'live', name: 'Live', where: 'both', view: ['head', 'section', 'supervisor'], ready: true },
    { id: 'dealers', name: 'Dealers', where: 'both', view: ['head', 'section', 'supervisor'], ready: true },
    { id: 'approvals', name: 'Approvals', where: 'both', view: ['head'], ready: true },
    { id: 'messages', name: 'Messages', where: 'both', view: ['head', 'section', 'supervisor'], ready: true }
  ]
};

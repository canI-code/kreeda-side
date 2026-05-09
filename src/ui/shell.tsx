// Server-rendered SPA shell. The frontend bundle (public/static/app.js) takes over
// after this DOM is delivered; routes are handled client-side via hash.
export function AppShell() {
  return (
    <div id="app-shell" class="min-h-screen bg-cream text-slate-900">
      <div id="app-loader" class="fixed inset-0 grid place-items-center bg-cream z-50">
        <div class="flex flex-col items-center gap-3">
          <img src="/static/logo.svg" alt="Kreeda" class="w-12 h-12 rounded-2xl shadow-md animate-pulse" />
          <p class="text-slate-500 text-sm">Loading Kreeda…</p>
        </div>
      </div>

      <header id="app-header" class="hidden sticky top-0 z-30 backdrop-blur bg-cream/80 border-b border-orange-100/60 px-4 py-3">
        <div class="max-w-2xl mx-auto flex items-center gap-3">
          <a href="#/feed" class="flex items-center gap-2 font-extrabold">
            <img src="/static/logo.svg" alt="Kreeda" class="w-8 h-8 rounded-xl shadow-sm" />
            <span>Kreeda</span>
          </a>
          <div id="header-title" class="ml-2 text-sm text-slate-500"></div>
          <div class="ml-auto flex items-center gap-2">
            <button id="btn-notifs" class="relative w-9 h-9 rounded-xl bg-white shadow-sm grid place-items-center text-slate-600 hover:text-slate-900">
              <i class="fa-regular fa-bell"></i>
              <span id="notif-dot" class="hidden absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] grid place-items-center font-bold">0</span>
            </button>
            <button id="btn-logout-global" class="w-9 h-9 rounded-xl bg-white shadow-sm grid place-items-center text-slate-600 hover:text-slate-900" title="Log out">
              <i class="fa-solid fa-right-from-bracket"></i>
            </button>
          </div>
        </div>
      </header>

      <main id="app-root" class="max-w-2xl mx-auto px-4 pb-28 pt-4 min-h-screen"></main>

      <nav id="app-tabbar" class="hidden fixed bottom-0 inset-x-0 bg-white/90 backdrop-blur border-t border-slate-200 z-30">
        <div class="max-w-2xl mx-auto grid grid-cols-6 text-xs">
          <a href="#/feed"    data-tab="feed"    class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-solid fa-house text-lg"></i><span>Feed</span></a>
          <a href="#/tracker" data-tab="tracker" class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-solid fa-route text-lg"></i><span>Tracker</span></a>
          <a href="#/news"    data-tab="news"    class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-solid fa-newspaper text-lg"></i><span>News</span></a>
          <a href="#/coach"   data-tab="coach"   class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-solid fa-comments text-lg"></i><span>Coach</span></a>
          <a href="#/events"  data-tab="events"  class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-solid fa-calendar-days text-lg"></i><span>Events</span></a>
          <a href="#/profile" data-tab="profile" class="tab flex flex-col items-center py-3 text-slate-500"><i class="fa-regular fa-user text-lg"></i><span>Me</span></a>
        </div>
      </nav>

      <div id="toast-container" class="fixed top-3 inset-x-0 z-50 flex flex-col items-center gap-2 pointer-events-none"></div>
      <div id="modal-root"></div>

      <script src="https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js"></script>
      <script src="/static/app.js"></script>
    </div>
  )
}

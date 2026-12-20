import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { varsayilanAlintilar } from "./alintilar.js";

const firebaseConfig = {
  apiKey: "AIzaSyAXEbbuDgn4rLXLfai3XEGtKLAQh47Zu7U",
  authDomain: "satir-arasi-43f37.firebaseapp.com",
  projectId: "satir-arasi-43f37",
  storageBucket: "satir-arasi-43f37.firebasestorage.app",
  messagingSenderId: "754200203752",
  appId: "1:754200203752:web:3650d82670ee234ffed45d"
};

const ADMIN_EMAIL = "haticenisaak00@gmail.com";
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

let allQuotes = [...varsayilanAlintilar], filteredQuotes = [...allQuotes], currentQuote = null, historyStack = [];
let activeCategory = "Tümü", currentUser = null, isAdmin = false, replyingTo = null, activeProfileTab = "favs", activeSearchTab = "quotes", activePublicProfile = null;

const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let userProfile = ls.get("sa_profile", { nickname: "", bio: "", avatar: "", anonOpen: true });
let favIds = ls.get("sa_favs", []);
let myCollections = ls.get("sa_cols", [{ id: "col-1", name: "Favori Satırlarım", items: [] }]);
let stats = ls.get("sa_stats", { readCount: 0, catCounts: {}, streak: 1, lastDay: "", commentCount: 0, giftCount: 0 });
let soundEnabled = ls.get("sa_sound", true);

const BAD_WORDS = ["salak", "aptal", "gerizekalı", "mal", "orospu", "piç", "siktir", "amk", "aq", "yavşak", "şerefsiz"];
const containsProfanity = (txt) => BAD_WORDS.some(w => txt.toLowerCase().includes(w));
const $ = (id) => document.getElementById(id);

const els = {
  greetingLine: $("greetingLine"), brandHome: $("brandHome"), mainCard: $("mainCard"), quoteWrapper: $("quoteWrapper"),
  category: $("category"), dailyBadge: $("dailyBadge"), featuredBadge: $("featuredBadge"), quoteText: $("quoteText"),
  quoteAuthor: $("quoteAuthor"), likeBtn: $("likeBtn"), heartIcon: $("heartIcon"), likeCount: $("likeCount"),
  dynamicReactions: $("dynamicReactions"), addEmojiBtn: $("addEmojiBtn"), emojiPopover: $("emojiPopover"),
  customEmojiInput: $("customEmojiInput"), customEmojiSubmit: $("customEmojiSubmit"), toggleCommentsBtn: $("toggleCommentsBtn"),
  commentCount: $("commentCount"), commentsDrawer: $("commentsDrawer"), closeCommentsBtn: $("closeCommentsBtn"),
  commentsList: $("commentsList"), replyingBar: $("replyingBar"), replyingText: $("replyingText"),
  cancelReplyBtn: $("cancelReplyBtn"), commentForm: $("commentForm"), commentTextInput: $("commentTextInput"),
  prevQuoteBtn: $("prevQuoteBtn"), newQuoteBtn: $("newQuoteBtn"), shareBtn: $("shareBtn"), giftBtn: $("giftBtn"),
  copyBtn: $("copyBtn"), openModalBtn: $("openModalBtn"), footerCounter: $("footerCounter"), streakCounter: $("streakCounter"),
  adminBar: $("adminBar"), adminFeaturedBtn: $("adminFeaturedBtn"), adminEditBtn: $("adminEditBtn"), adminDeleteBtn: $("adminDeleteBtn"),
  reportsBtn: $("reportsBtn"), reportsCount: $("reportsCount"), soundBtn: $("soundBtn"), navAvatar: $("navAvatar"),
  navAvatarIcon: $("navAvatarIcon"), profileBtnLabel: $("profileBtnLabel"), dedicationBanner: $("dedicationBanner")
};

function openModal(id) { $(id)?.classList.add("open"); }
function closeModal(id) { $(id)?.classList.remove("open"); }
document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => {
  if (btn.dataset.close === "envelopeModalOverlay") clearGiftCinemaEffects();
  closeModal(btn.dataset.close);
}));
document.querySelectorAll(".modal-overlay").forEach(ov => ov.addEventListener("click", (e) => {
  if (e.target === ov) {
    if (ov.id === "envelopeModalOverlay") clearGiftCinemaEffects();
    ov.classList.remove("open");
  }
}));

function playPaperSound() {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = "triangle"; osc.frequency.setValueAtTime(320, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.04, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.06);
  } catch {}
}
function updateSoundIcon() {
  if (!els.soundBtn) return;
  els.soundBtn.innerHTML = soundEnabled
    ? `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`
    : `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
}
els.soundBtn?.addEventListener("click", () => { soundEnabled = !soundEnabled; ls.set("sa_sound", soundEnabled); updateSoundIcon(); });

function applyAppearance() {
  const theme = ls.get("sa_theme", "light"), font = ls.get("sa_font", "lora"), navMode = ls.get("sa_nav_mode", "classic");
  document.body.dataset.theme = theme; document.body.dataset.font = font; document.body.dataset.navMode = navMode;
  document.querySelectorAll("[data-set-theme]").forEach(b => b.classList.toggle("active", b.dataset.setTheme === theme));
  document.querySelectorAll("[data-set-font]").forEach(b => b.classList.toggle("active", b.dataset.setFont === font));
  document.querySelectorAll("[data-set-nav]").forEach(b => b.classList.toggle("active", b.dataset.setNav === navMode));
}
$("appearanceBtn")?.addEventListener("click", () => openModal("appearanceModalOverlay"));
document.querySelectorAll("[data-set-theme]").forEach(b => b.addEventListener("click", () => { ls.set("sa_theme", b.dataset.setTheme); applyAppearance(); }));
document.querySelectorAll("[data-set-font]").forEach(b => b.addEventListener("click", () => { ls.set("sa_font", b.dataset.setFont); applyAppearance(); }));
document.querySelectorAll("[data-set-nav]").forEach(b => b.addEventListener("click", () => { ls.set("sa_nav_mode", b.dataset.setNav); applyAppearance(); }));

function updateGreetingAndStreak() {
  const h = new Date().getHours(), greet = h < 6 ? "Gece okuru hoş geldin" : h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
  if (els.greetingLine) els.greetingLine.textContent = userProfile.nickname ? `${greet}, ${userProfile.nickname}` : greet;
  const today = new Date().toISOString().slice(0, 10);
  if (stats.lastDay !== today) {
    stats.streak = stats.lastDay === new Date(Date.now() - 86400000).toISOString().slice(0, 10) ? (stats.streak || 0) + 1 : 1;
    stats.lastDay = today; ls.set("sa_stats", stats);
  }
  if (els.streakCounter) els.streakCounter.textContent = `${stats.streak} günlük okuma serisi`;
}

function getDailyQuoteId() { const d = new Date(); return allQuotes[(d.getFullYear() * 1000 + (d.getMonth() + 1) * 40 + d.getDate()) % allQuotes.length]?.id; }

function applyFilter(cat) {
  activeCategory = cat;
  document.querySelectorAll(".filter-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === cat));
  filteredQuotes = cat === "Tümü" ? [...allQuotes] : cat === "Kurucu" ? allQuotes.filter(q => q.kurucuSecimi) : allQuotes.filter(q => q.kategori === cat);
  if (!filteredQuotes.length) filteredQuotes = [...allQuotes];
  showRandomQuote();
}
document.querySelectorAll(".filter-btn").forEach(btn => btn.addEventListener("click", () => applyFilter(btn.dataset.cat)));

function renderSongBadge(q) {
  if (!els.quoteWrapper) return;
  let box = $("songListenBox");
  const url = q.sarkiUrl?.trim();
  if (!url || !/^https?:\/\//i.test(url)) { if (box) box.remove(); return; }
  const lower = url.toLowerCase();
  const label = lower.includes("spotify") ? "Spotify'da Dinle" : (lower.includes("youtube") || lower.includes("youtu.be")) ? "YouTube'da Dinle" : "Şarkıyı Dinle";
  if (!box) { box = document.createElement("div"); box.id = "songListenBox"; box.style.marginTop = "10px"; els.quoteWrapper.appendChild(box); }
  box.innerHTML = `<a href="${url}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:6px 12px;font-size:0.8rem;">${label}</a>`;
}

function renderQuote(q, pushHistory = true) {
  if (!q) return;
  if (pushHistory && currentQuote && currentQuote.id !== q.id) { historyStack.push(currentQuote); if (els.prevQuoteBtn) els.prevQuoteBtn.disabled = false; }
  currentQuote = q; stats.readCount = (stats.readCount || 0) + 1; stats.catCounts[q.kategori] = (stats.catCounts[q.kategori] || 0) + 1; ls.set("sa_stats", stats);
  els.quoteWrapper?.classList.add("fade-out");
  setTimeout(() => {
    if (els.category) els.category.textContent = q.kategori;
    if (els.quoteText) els.quoteText.textContent = `“${q.metin}”`;
    if (els.quoteAuthor) els.quoteAuthor.textContent = `— ${q.kaynak || "Anonim"}`;
    renderSongBadge(q);
    els.dailyBadge?.classList.toggle("show", q.id === getDailyQuoteId());
    els.featuredBadge?.classList.toggle("show", !!q.kurucuSecimi);
    els.adminBar?.classList.toggle("show", isAdmin);
    els.adminFeaturedBtn?.classList.toggle("active", !!q.kurucuSecimi);
    const isFav = favIds.includes(q.id);
    els.likeBtn?.classList.toggle("liked", isFav);
    if (els.heartIcon) els.heartIcon.textContent = isFav ? "♥" : "♡";
    if (els.likeCount) els.likeCount.textContent = q.begeni || 0;
    if (els.commentCount) els.commentCount.textContent = q.yorumSayisi || 0;
    renderReactions(q);
    els.quoteWrapper?.classList.remove("fade-out");
    if (els.footerCounter) els.footerCounter.textContent = `Satır Arası · ${allQuotes.length} satır birikti`;
    if (els.commentsDrawer?.classList.contains("open")) loadComments(q.id);
  }, 160);
}

function showRandomQuote() { playPaperSound(); const pool = filteredQuotes.length > 1 ? filteredQuotes.filter(q => q.id !== currentQuote?.id) : filteredQuotes; renderQuote(pool[Math.floor(Math.random() * pool.length)], true); }
els.newQuoteBtn?.addEventListener("click", showRandomQuote);
els.prevQuoteBtn?.addEventListener("click", () => { if (!historyStack.length) return; const prev = historyStack.pop(); els.prevQuoteBtn.disabled = historyStack.length === 0; playPaperSound(); renderQuote(prev, false); });

let swipeStartX = 0, swipeDeltaX = 0, swipeActive = false;
function startSwipe(x, target) { if (document.body.dataset.navMode !== "swipe" || target?.closest("button, input, textarea, select, a")) return; swipeActive = true; swipeStartX = x; swipeDeltaX = 0; els.mainCard?.classList.add("swiping"); }
function moveSwipe(x) { if (!swipeActive || !els.mainCard) return; swipeDeltaX = x - swipeStartX; els.mainCard.style.transform = `translateX(${swipeDeltaX * .45}px) rotate(${swipeDeltaX * .02}deg)`; }
function endSwipe() { if (!swipeActive) return; swipeActive = false; if (els.mainCard) { els.mainCard.classList.remove("swiping"); els.mainCard.style.transform = ""; } if (swipeDeltaX < -70) showRandomQuote(); else if (swipeDeltaX > 70) historyStack.length ? els.prevQuoteBtn?.click() : showRandomQuote(); swipeDeltaX = 0; }
els.mainCard?.addEventListener("touchstart", (e) => { if (e.touches.length === 1) startSwipe(e.touches[0].clientX, e.target); }, { passive: true });
els.mainCard?.addEventListener("touchmove", (e) => { if (e.touches.length === 1) moveSwipe(e.touches[0].clientX); }, { passive: true });
els.mainCard?.addEventListener("touchend", endSwipe);
els.mainCard?.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") startSwipe(e.clientX, e.target); });
window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && swipeActive) moveSwipe(e.clientX); });
window.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse" && swipeActive) endSwipe(); });

function renderReactions(q) { if (!els.dynamicReactions) return; els.dynamicReactions.innerHTML = ""; Object.entries(q.tepkiler || {}).forEach(([k, c]) => { if (c <= 0) return; const b = document.createElement("button"); b.className = "react-btn"; b.textContent = `${k} ${c}`; b.addEventListener("click", () => addReaction(k)); els.dynamicReactions.appendChild(b); }); }
async function addReaction(k) { if (!currentQuote || !k) return; currentQuote.tepkiler = currentQuote.tepkiler || {}; currentQuote.tepkiler[k] = (currentQuote.tepkiler[k] || 0) + 1; renderReactions(currentQuote); els.emojiPopover?.classList.remove("open"); try { if (!currentQuote.id.startsWith("def-")) await updateDoc(doc(db, "alintilar", currentQuote.id), { [`tepkiler.${k}`]: increment(1) }); } catch {} }
els.likeBtn?.addEventListener("click", async () => { if (!currentQuote) return; const i = favIds.indexOf(currentQuote.id), add = i === -1; if (add) { favIds.push(currentQuote.id); currentQuote.begeni = (currentQuote.begeni || 0) + 1; } else { favIds.splice(i, 1); currentQuote.begeni = Math.max(0, (currentQuote.begeni || 1) - 1); } ls.set("sa_favs", favIds); els.likeBtn.classList.toggle("liked", add); if (els.heartIcon) els.heartIcon.textContent = add ? "♥" : "♡"; if (els.likeCount) els.likeCount.textContent = currentQuote.begeni; try { if (!currentQuote.id.startsWith("def-")) await updateDoc(doc(db, "alintilar", currentQuote.id), { begeni: increment(add ? 1 : -1) }); } catch {} });
els.addEmojiBtn?.addEventListener("click", (e) => { e.stopPropagation(); els.emojiPopover?.classList.toggle("open"); });
document.addEventListener("click", (e) => { if (!e.target.closest(".reactions-wrap")) els.emojiPopover?.classList.remove("open"); });
document.querySelectorAll(".emoji-opt").forEach(b => b.addEventListener("click", () => addReaction(b.dataset.emoji)));
els.customEmojiSubmit?.addEventListener("click", () => { const v = els.customEmojiInput?.value.trim(); if (v) { addReaction(v); els.customEmojiInput.value = ""; } });

els.toggleCommentsBtn?.addEventListener("click", () => { els.commentsDrawer?.classList.toggle("open"); if (els.commentsDrawer?.classList.contains("open") && currentQuote) loadComments(currentQuote.id); });
els.closeCommentsBtn?.addEventListener("click", () => els.commentsDrawer?.classList.remove("open"));
els.cancelReplyBtn?.addEventListener("click", () => { replyingTo = null; els.replyingBar?.classList.remove("show"); });
async function loadComments(quoteId) {
  if (!els.commentsList) return; els.commentsList.innerHTML = `<p class="empty-msg">Yorumlar yükleniyor...</p>`;
  try {
    const snap = await getDocs(query(collection(db, "yorumlar"), where("quoteId", "==", quoteId), orderBy("tarih", "asc")));
    if (snap.empty) { els.commentsList.innerHTML = `<p class="empty-msg">İlk yorumu sen bırak.</p>`; return; }
    els.commentsList.innerHTML = "";
    snap.forEach(d => { const c = d.data(), div = document.createElement("div"); div.className = "comment-item"; div.innerHTML = `${c.yanitlanan ? `<div class="comment-reply-tag">↳ ${c.yanitlanan} yanıtlandı</div>` : ""}<div class="comment-head"><strong>${c.yazar || "Anonim"}</strong><button type="button" class="text-link-btn reply-btn">Yanıtla</button></div><div class="comment-body"></div>`; div.querySelector(".comment-body").textContent = c.metin; div.querySelector(".reply-btn").addEventListener("click", () => { replyingTo = c.yazar || "Anonim"; if (els.replyingText) els.replyingText.textContent = `${replyingTo} yanıtlanıyor`; els.replyingBar?.classList.add("show"); els.commentTextInput?.focus(); }); els.commentsList.appendChild(div); });
  } catch { els.commentsList.innerHTML = `<p class="empty-msg">Henüz yorum yok.</p>`; }
}
els.commentForm?.addEventListener("submit", async (e) => { e.preventDefault(); if (!currentQuote || !els.commentTextInput) return; const metin = els.commentTextInput.value.trim(); if (!metin) return; els.commentTextInput.value = ""; try { await addDoc(collection(db, "yorumlar"), { quoteId: currentQuote.id, yazar: userProfile.nickname || currentUser?.displayName || "Anonim", metin, yanitlanan: replyingTo || "", tarih: serverTimestamp() }); stats.commentCount = (stats.commentCount || 0) + 1; ls.set("sa_stats", stats); replyingTo = null; els.replyingBar?.classList.remove("show"); currentQuote.yorumSayisi = (currentQuote.yorumSayisi || 0) + 1; if (els.commentCount) els.commentCount.textContent = currentQuote.yorumSayisi; loadComments(currentQuote.id); } catch { alert("Yorum gönderilemedi."); } });

function updateNavProfileUI() { if (els.profileBtnLabel) els.profileBtnLabel.textContent = userProfile.nickname || "Profil"; if (userProfile.avatar && els.navAvatar) { els.navAvatar.src = userProfile.avatar; els.navAvatar.classList.add("show"); if (els.navAvatarIcon) els.navAvatarIcon.style.display = "none"; } else { els.navAvatar?.classList.remove("show"); if (els.navAvatarIcon) els.navAvatarIcon.style.display = "block"; } updateGreetingAndStreak(); }
$("avatarFileInput")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = (ev) => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = 160; c.height = 160; const ctx = c.getContext("2d"), m = Math.min(img.width, img.height); ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 160, 160); userProfile.avatar = c.toDataURL("image/jpeg", .78); renderAvatarPreview(); }; img.src = ev.target.result; }; r.readAsDataURL(f); });
function renderAvatarPreview() { const box = $("avatarPreview"); if (!box) return; const inp = $("avatarFileInput"); box.innerHTML = userProfile.avatar ? `<img src="${userProfile.avatar}" alt="">` : `<span>${(userProfile.nickname || "?").slice(0, 1).toUpperCase()}</span>`; if (inp) box.appendChild(inp); }
function computeBadges(n, l, c) { return [{ title: n >= 25 ? "Altın Kalem" : n >= 10 ? "Gümüş Kalem" : "Bronz Kalem", cur: n, target: n >= 10 ? 25 : n >= 3 ? 10 : 3, unit: "paylaşım", unlocked: n >= 3 }, { title: l >= 50 ? "İlham Kaynağı" : "Ufak Kıvılcım", cur: l, target: l >= 5 ? 50 : 5, unit: "beğeni", unlocked: l >= 5 }, { title: "Söz Dostu", cur: c, target: 15, unit: "yorum", unlocked: c >= 15 }]; }
function renderBadgesGrid(el, n, l, c) { if (!el) return; el.innerHTML = computeBadges(n, l, c).map(b => `<div class="badge-card ${b.unlocked ? "unlocked" : ""}"><div class="badge-title">${b.title}</div><div class="badge-sub">${b.cur}/${b.target} ${b.unit}</div><div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, Math.round((b.cur / b.target) * 100))}%"></div></div></div>`).join(""); }

$("saveProfileBtn")?.addEventListener("click", async () => { const nick = $("nicknameInput")?.value.trim().replace(/\s+/g, "").slice(0, 24), bio = $("bioInput")?.value.trim().slice(0, 120) || ""; if (!nick) return alert("Takma ad gir."); userProfile.nickname = nick; userProfile.bio = bio; ls.set("sa_profile", userProfile); updateNavProfileUI(); renderAvatarPreview(); try { await setDoc(doc(db, "okurlar", nick.toLowerCase()), { nickname: nick, bio, avatar: userProfile.avatar || "", anonOpen: userProfile.anonOpen !== false, uid: currentUser?.uid || "", guncelleme: serverTimestamp() }, { merge: true }); alert("Profil kaydedildi."); } catch { alert("Bu cihaza kaydedildi."); } });
$("copyProfileLinkBtn")?.addEventListener("click", () => { if (!userProfile.nickname) return alert("Önce takma ad kaydet."); navigator.clipboard?.writeText(`${location.origin}${location.pathname}?profil=${encodeURIComponent(userProfile.nickname)}`); alert("Profil linki kopyalandı."); });
$("profileBtn")?.addEventListener("click", () => { if ($("nicknameInput")) $("nicknameInput").value = userProfile.nickname || ""; if ($("bioInput")) $("bioInput").value = userProfile.bio || ""; renderAvatarPreview(); checkWrappedBanner(); const mine = allQuotes.filter(q => q.ekleyen && userProfile.nickname && q.ekleyen.toLowerCase() === userProfile.nickname.toLowerCase()); renderBadgesGrid($("badgesGrid"), mine.length, mine.reduce((s, q) => s + (q.begeni || 0), 0), stats.commentCount || 0); if ($("profileFavCount")) $("profileFavCount").textContent = favIds.length; if ($("profileMineCount")) $("profileMineCount").textContent = mine.length; if ($("profileColCount")) $("profileColCount").textContent = myCollections.length; renderAuthArea(); renderProfileTab(activeProfileTab); openModal("profileModalOverlay"); });
function renderAuthArea() { const area = $("profileAuthArea"); if (!area) return; if (currentUser) { area.innerHTML = `<div class="switch-row"><span>${currentUser.email}</span><button type="button" class="text-link-btn" id="logoutBtn">Çıkış</button></div>`; $("logoutBtn")?.addEventListener("click", () => signOut(auth)); } else { area.innerHTML = `<button type="button" class="btn-secondary" id="googleLoginBtn" style="width:100%;justify-content:center;">Google ile Giriş Yap</button>`; $("googleLoginBtn")?.addEventListener("click", () => signInWithPopup(auth, provider).catch(() => {})); } }
["Favs", "Mine", "Cols", "Inbox"].forEach(t => $(`tab${t}`)?.addEventListener("click", () => { activeProfileTab = t.toLowerCase(); ["Favs", "Mine", "Cols", "Inbox"].forEach(x => $(`tab${x}`)?.classList.toggle("active", x === t)); renderProfileTab(activeProfileTab); }));

async function renderProfileTab(tab) {
  const box = $("profileListContent"); if (!box) return;
  if (tab === "favs") { const list = allQuotes.filter(q => favIds.includes(q.id)); box.innerHTML = list.length ? "" : `<p class="empty-msg">Henüz beğeni yok.</p>`; list.forEach(q => box.appendChild(createQuoteListItem(q, "profileModalOverlay"))); }
  else if (tab === "mine") { const list = allQuotes.filter(q => q.ekleyen && userProfile.nickname && q.ekleyen.toLowerCase() === userProfile.nickname.toLowerCase()); box.innerHTML = list.length ? "" : `<p class="empty-msg">Henüz eklediğin satır yok.</p>`; list.forEach(q => box.appendChild(createQuoteListItem(q, "profileModalOverlay"))); }
  else if (tab === "cols") { box.innerHTML = myCollections.map(c => `<div class="list-item"><div class="list-item-text">${c.name}</div><div class="list-item-meta"><span>${c.items.length} satır</span></div></div>`).join(""); }
  else {
    box.innerHTML = `<div class="switch-row"><span>Anonim alım: <strong>${userProfile.anonOpen !== false ? "Açık" : "Kapalı"}</strong></span><button type="button" class="btn-secondary" id="toggleAnonBtn" style="padding:4px 10px;font-size:0.76rem;">${userProfile.anonOpen !== false ? "Kapat" : "Aç"}</button></div><div id="inboxItems"><p class="empty-msg">Yükleniyor...</p></div>`;
    $("toggleAnonBtn")?.addEventListener("click", async () => { userProfile.anonOpen = userProfile.anonOpen === false; ls.set("sa_profile", userProfile); if (userProfile.nickname) { try { await setDoc(doc(db, "okurlar", userProfile.nickname.toLowerCase()), { anonOpen: userProfile.anonOpen }, { merge: true }); } catch {} } renderProfileTab("inbox"); });
    if (!userProfile.nickname) { if ($("inboxItems")) $("inboxItems").innerHTML = `<p class="empty-msg">Önce takma ad kaydet.</p>`; return; }
    try { const snap = await getDocs(query(collection(db, "anonimMesajlar"), where("hedef", "==", userProfile.nickname.toLowerCase()))); if ($("profileInboxCount")) $("profileInboxCount").textContent = snap.size; if ($("inboxItems")) $("inboxItems").innerHTML = snap.empty ? `<p class="empty-msg">Mesaj yok.</p>` : ""; snap.forEach(d => { const m = d.data(), div = document.createElement("div"); div.className = "list-item"; div.innerHTML = `<div class="list-item-text">“${m.metin}”</div><div class="list-item-meta"><span>Anonim</span><button type="button" class="text-link-btn del-anon">Sil</button></div>`; div.querySelector(".del-anon")?.addEventListener("click", async (e) => { e.stopPropagation(); await deleteDoc(doc(db, "anonimMesajlar", d.id)); div.remove(); }); $("inboxItems")?.appendChild(div); }); } catch {}
  }
}

async function openPublicProfile(nick) {
  const key = nick.toLowerCase(); activePublicProfile = { nickname: nick, bio: "", avatar: "", anonOpen: true };
  try { const s = await getDoc(doc(db, "okurlar", key)); if (s.exists()) activePublicProfile = { ...activePublicProfile, ...s.data() }; } catch {}
  if ($("pubProfileTitle")) $("pubProfileTitle").textContent = `@${activePublicProfile.nickname}`;
  if ($("pubName")) $("pubName").textContent = activePublicProfile.nickname;
  if ($("pubBio")) $("pubBio").textContent = activePublicProfile.bio || "Satır Arası okuru";
  if ($("pubAvatar")) $("pubAvatar").innerHTML = activePublicProfile.avatar ? `<img src="${activePublicProfile.avatar}" alt="">` : `<span>${activePublicProfile.nickname.slice(0, 1).toUpperCase()}</span>`;
  const list = allQuotes.filter(q => q.ekleyen && q.ekleyen.toLowerCase() === key);
  renderBadgesGrid($("pubBadgesGrid"), list.length, list.reduce((s, q) => s + (q.begeni || 0), 0), 0);
  if ($("pubAnonBox")) $("pubAnonBox").style.display = activePublicProfile.anonOpen === false ? "none" : "block";
  if ($("pubQuotesList")) { $("pubQuotesList").innerHTML = list.length ? "" : `<p class="empty-msg">Satır yok.</p>`; list.forEach(q => $("pubQuotesList").appendChild(createQuoteListItem(q, "publicProfileModalOverlay"))); }
  openModal("publicProfileModalOverlay");
}
$("sendAnonForm")?.addEventListener("submit", async (e) => { e.preventDefault(); if (!activePublicProfile) return; if (Date.now() - ls.get("sa_last_anon", 0) < 30000) return alert("30 saniye bekle."); const metin = $("anonMsgInput")?.value.trim(); if (!metin || containsProfanity(metin)) return; try { await addDoc(collection(db, "anonimMesajlar"), { hedef: activePublicProfile.nickname.toLowerCase(), metin, tarih: serverTimestamp() }); ls.set("sa_last_anon", Date.now()); $("anonMsgInput").value = ""; alert("İletildi."); } catch {} });
function createQuoteListItem(q, closeId) { const div = document.createElement("div"); div.className = "list-item"; div.innerHTML = `<div class="list-item-text">“${q.metin}”</div><div class="list-item-meta"><span>${q.kaynak || "Anonim"}</span><span>${q.kategori}</span></div>`; div.addEventListener("click", () => { renderQuote(q, true); closeModal(closeId); }); return div; }

$("archiveBtn")?.addEventListener("click", () => { if ($("archiveSearchInput")) $("archiveSearchInput").value = ""; renderSearchResults(); openModal("archiveModalOverlay"); });
$("searchTabQuotes")?.addEventListener("click", () => { activeSearchTab = "quotes"; $("searchTabQuotes")?.classList.add("active"); $("searchTabReaders")?.classList.remove("active"); renderSearchResults(); });
$("searchTabReaders")?.addEventListener("click", () => { activeSearchTab = "readers"; $("searchTabReaders")?.classList.add("active"); $("searchTabQuotes")?.classList.remove("active"); renderSearchResults(); });
$("archiveSearchInput")?.addEventListener("input", renderSearchResults);
async function renderSearchResults() {
  const term = $("archiveSearchInput")?.value.trim().toLowerCase() || "", list = $("archiveList"); if (!list) return;
  if (activeSearchTab === "quotes") { const m = allQuotes.filter(q => !term || (q.metin || "").toLowerCase().includes(term) || (q.kaynak || "").toLowerCase().includes(term)); list.innerHTML = m.length ? "" : `<p class="empty-msg">Sonuç yok.</p>`; m.slice(0, 40).forEach(q => list.appendChild(createQuoteListItem(q, "archiveModalOverlay"))); return; }
  try { const snap = await getDocs(query(collection(db, "okurlar"), limit(40))), r = []; snap.forEach(d => r.push({ id: d.id, ...d.data() })); const f = r.filter(x => !term || (x.nickname || "").toLowerCase().includes(term)); list.innerHTML = f.length ? "" : `<p class="empty-msg">Okur yok.</p>`; f.forEach(x => { const div = document.createElement("div"); div.className = "reader-row"; div.innerHTML = `<div class="avatar-circle">${x.avatar ? `<img src="${x.avatar}" alt="">` : `<span>${(x.nickname || "?").slice(0, 1).toUpperCase()}</span>`}</div><div><strong>@${x.nickname || x.id}</strong><div style="font-size:.78rem;color:var(--text-muted);">${x.bio || "Okur"}</div></div>`; div.addEventListener("click", () => { closeModal("archiveModalOverlay"); openPublicProfile(x.nickname || x.id); }); list.appendChild(div); }); } catch {}
}

let duelVotes = ls.get("sa_duel_votes", {});
function renderDuel() {
  const c = $("duelContainer"); if (!c) return;
  const pool = [...allQuotes], a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], pair = [a, pool[Math.floor(Math.random() * pool.length)]];
  const key = pair.map(q => q.id).sort().join("_"), v = duelVotes[key] || { a: 0, b: 0, picked: "" }, tot = (v.a || 0) + (v.b || 0);
  c.innerHTML = "";
  pair.forEach((q, i) => { const side = i === 0 ? "a" : "b", pct = tot ? Math.round(((v[side] || 0) / tot) * 100) : 50, btn = document.createElement("button"); btn.type = "button"; btn.className = `duel-option ${v.picked ? "duel-voted" : ""} ${v.picked === side ? "voted" : ""}`; btn.innerHTML = `<div class="list-item-text">“${q.metin}”</div><div class="list-item-meta"><span>${q.kaynak || "Anonim"}</span><span>${q.kategori}</span></div><div class="duel-bar-bg"><div class="duel-bar-fill" style="width:${pct}%"></div></div><div class="duel-pct">%${pct}</div>`; btn.addEventListener("click", async () => { v[side] = (v[side] || 0) + 1; v.picked = side; duelVotes[key] = v; ls.set("sa_duel_votes", duelVotes); try { await setDoc(doc(db, "duellolar", key), { a: v.a, b: v.b }, { merge: true }); } catch {} renderDuel(); }); c.appendChild(btn); });
  const r = document.createElement("button"); r.type = "button"; r.className = "btn-secondary"; r.style.width = "100%"; r.style.justifyContent = "center"; r.textContent = "Yeni Çift"; r.addEventListener("click", renderDuel); c.appendChild(r);
}
$("duelBtn")?.addEventListener("click", () => { renderDuel(); openModal("duelModalOverlay"); });

$("popularBtn")?.addEventListener("click", () => { const l = $("popList"); if (!l) return; l.innerHTML = ""; [...allQuotes].sort((a, b) => (b.begeni || 0) - (a.begeni || 0)).slice(0, 20).forEach(q => { const d = createQuoteListItem(q, "popModalOverlay"); d.querySelector(".list-item-meta").innerHTML = `<span>${q.kaynak || "Anonim"}</span><span>♥ ${q.begeni || 0}</span>`; l.appendChild(d); }); openModal("popModalOverlay"); });
$("saveToColBtn")?.addEventListener("click", () => { if (!currentQuote) return; const l = $("colSelectList"); if (!l) return; l.innerHTML = ""; myCollections.forEach(col => { const ex = col.items.includes(currentQuote.id), b = document.createElement("button"); b.type = "button"; b.className = `col-chip ${ex ? "active" : ""}`; b.textContent = `${ex ? "✓ " : ""}${col.name} (${col.items.length})`; b.addEventListener("click", () => { if (ex) col.items = col.items.filter(id => id !== currentQuote.id); else col.items.push(currentQuote.id); ls.set("sa_cols", myCollections); $("saveToColBtn")?.click(); }); l.appendChild(b); }); openModal("collectionModalOverlay"); });
$("createColBtn")?.addEventListener("click", () => { const n = $("newColNameInput")?.value.trim(); if (!n) return; myCollections.push({ id: `col-${Date.now()}`, name: n, items: currentQuote ? [currentQuote.id] : [] }); ls.set("sa_cols", myCollections); $("newColNameInput").value = ""; $("saveToColBtn")?.click(); });

let currentWeeklyQuestion = "Bu hafta seni en çok düşündüren cümle neydi?";
async function loadWeeklyQuestion() {
  if ($("weeklyQuestionText")) $("weeklyQuestionText").textContent = currentWeeklyQuestion;
  if ($("adminWeeklyEdit")) $("adminWeeklyEdit").style.display = isAdmin ? "block" : "none";
  try { const s = await getDoc(doc(db, "ayarlar", "haftaninSorusu")); if (s.exists() && s.data().soru) { currentWeeklyQuestion = s.data().soru; if ($("weeklyQuestionText")) $("weeklyQuestionText").textContent = currentWeeklyQuestion; } } catch {}
  try { const snap = await getDocs(query(collection(db, "haftaninCevaplari"), orderBy("tarih", "desc"), limit(30))); if ($("weeklyAnswersList")) { $("weeklyAnswersList").innerHTML = snap.empty ? `<p class="empty-msg">İlk cevabı sen bırak.</p>` : ""; snap.forEach(d => { const a = d.data(), div = document.createElement("div"); div.className = "comment-item"; div.innerHTML = `<div class="comment-head"><strong>${a.yazar || "Anonim"}</strong></div><div class="comment-body"></div>`; div.querySelector(".comment-body").textContent = a.metin; $("weeklyAnswersList").appendChild(div); }); } } catch {}
}
$("weeklyBtn")?.addEventListener("click", () => { loadWeeklyQuestion(); openModal("weeklyModalOverlay"); });
$("saveWeeklyQBtn")?.addEventListener("click", async () => { if (!isAdmin) return; const v = $("weeklyQuestionInput")?.value.trim(); if (!v) return; await setDoc(doc(db, "ayarlar", "haftaninSorusu"), { soru: v }, { merge: true }); currentWeeklyQuestion = v; if ($("weeklyQuestionText")) $("weeklyQuestionText").textContent = v; });
$("weeklyAnswerForm")?.addEventListener("submit", async (e) => { e.preventDefault(); const m = $("weeklyAnswerInput")?.value.trim(); if (!m) return; $("weeklyAnswerInput").value = ""; await addDoc(collection(db, "haftaninCevaplari"), { yazar: userProfile.nickname || currentUser?.displayName || "Anonim", metin: m, tarih: serverTimestamp() }); loadWeeklyQuestion(); });

$("reportCardBtn")?.addEventListener("click", async () => { if (!currentQuote) return; await addDoc(collection(db, "bildirimler"), { quoteId: currentQuote.id, metin: currentQuote.metin, bildiren: userProfile.nickname || "Anonim", tarih: serverTimestamp() }); alert("Bildirimin alındı."); });
async function loadReportsCount() { if (!isAdmin || !els.reportsBtn) return; const snap = await getDocs(collection(db, "bildirimler")); els.reportsBtn.style.display = snap.size > 0 ? "inline-flex" : "none"; if (els.reportsCount) els.reportsCount.textContent = String(snap.size); }
$("reportsBtn")?.addEventListener("click", async () => { const l = $("reportsList"); if (!l) return; l.innerHTML = ""; openModal("reportsModalOverlay"); const snap = await getDocs(collection(db, "bildirimler")); snap.forEach(d => { const r = d.data(), div = document.createElement("div"); div.className = "list-item"; div.innerHTML = `<div class="list-item-text">“${r.metin || ""}”</div><div class="list-item-meta"><span>${r.bildiren || "Anonim"}</span><button type="button" class="text-link-btn del-rep">Kapat</button></div>`; div.querySelector(".del-rep")?.addEventListener("click", async (e) => { e.stopPropagation(); await deleteDoc(doc(db, "bildirimler", d.id)); div.remove(); loadReportsCount(); }); l.appendChild(div); }); });

function checkWrappedBanner() { $("wrappedBanner")?.classList.toggle("show", new Date().toISOString().slice(5, 10) === "12-13" || (stats.readCount || 0) >= 10); }
$("openWrappedBtn")?.addEventListener("click", () => { const topCat = Object.entries(stats.catCounts || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || "Kitap"; $("wrappedContent").innerHTML = `<div style="font-family:'Lora',serif;font-size:1.15rem;margin-bottom:6px;">Satır Arası Okuma Özetin</div><div class="wrapped-stat-grid"><div class="wrapped-stat"><span>Okunan Kart</span><strong>${stats.readCount || 0}</strong></div><div class="wrapped-stat"><span>Favori</span><strong>${favIds.length}</strong></div><div class="wrapped-stat"><span>En Sevilen Tür</span><strong>${topCat}</strong></div><div class="wrapped-stat"><span>Seri</span><strong>${stats.streak || 1} gün</strong></div></div>`; openModal("wrappedModalOverlay"); });

$("openModalBtn")?.addEventListener("click", () => { $("editId").value = ""; $("formModalTitle").textContent = "Yeni Satır Ekle"; $("submitBtn").textContent = "Ekle"; $("quoteForm")?.reset(); openModal("addModalOverlay"); });
$("quoteForm")?.addEventListener("submit", async (e) => { e.preventDefault(); const metin = $("inputText")?.value.trim(); if (!metin) return; const payload = { metin, kategori: $("inputCategory")?.value || "Kitap", kaynak: $("inputAuthor")?.value.trim() || userProfile.nickname || "Anonim", sarkiUrl: $("inputSongUrl")?.value.trim() || "", ekleyen: userProfile.nickname || currentUser?.displayName || "" }; const editId = $("editId")?.value; if (editId && !editId.startsWith("def-")) { await updateDoc(doc(db, "alintilar", editId), payload); const t = allQuotes.find(q => q.id === editId); if (t) Object.assign(t, payload); } else { const ref = await addDoc(collection(db, "alintilar"), { ...payload, begeni: 0, yorumSayisi: 0, tarih: serverTimestamp() }); allQuotes.unshift({ id: ref.id, ...payload, begeni: 0, yorumSayisi: 0 }); } filteredQuotes = activeCategory === "Tümü" ? [...allQuotes] : allQuotes.filter(q => q.kategori === activeCategory); closeModal("addModalOverlay"); renderQuote(allQuotes[0], true); });
$("adminEditBtn")?.addEventListener("click", () => { if (!currentQuote || !isAdmin) return; $("editId").value = currentQuote.id; $("formModalTitle").textContent = "Satırı Düzenle"; $("submitBtn").textContent = "Kaydet"; $("inputCategory").value = currentQuote.kategori || "Kitap"; $("inputText").value = currentQuote.metin || ""; $("inputAuthor").value = currentQuote.kaynak || ""; $("inputSongUrl").value = currentQuote.sarkiUrl || ""; openModal("addModalOverlay"); });
$("adminDeleteBtn")?.addEventListener("click", async () => { if (!currentQuote || !isAdmin || !confirm("Silinsin mi?")) return; if (!currentQuote.id.startsWith("def-")) await deleteDoc(doc(db, "alintilar", currentQuote.id)); allQuotes = allQuotes.filter(q => q.id !== currentQuote.id); filteredQuotes = filteredQuotes.filter(q => q.id !== currentQuote.id); showRandomQuote(); });
$("adminFeaturedBtn")?.addEventListener("click", async () => { if (!currentQuote || !isAdmin) return; const v = !currentQuote.kurucuSecimi; currentQuote.kurucuSecimi = v; els.adminFeaturedBtn?.classList.toggle("active", v); els.featuredBadge?.classList.toggle("show", v); if (!currentQuote.id.startsWith("def-")) await updateDoc(doc(db, "alintilar", currentQuote.id), { kurucuSecimi: v }); });

$("copyBtn")?.addEventListener("click", () => { if (!currentQuote) return; navigator.clipboard?.writeText(`“${currentQuote.metin}” — ${currentQuote.kaynak || "Anonim"}`); alert("Kopyalandı."); });
els.shareBtn?.addEventListener("click", async () => { if (!currentQuote) return; const text = `“${currentQuote.metin}” — ${currentQuote.kaynak || "Anonim"}\n${location.href}`; if (navigator.share) { try { await navigator.share({ title: "Satır Arası", text }); return; } catch {} } try { await navigator.clipboard?.writeText(text); } catch {} window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer"); });

// Rehber sekmeleri
const GUIDE_ORDER = ["start", "discover", "gift", "profile"];
let activeGuideTab = "start";
function setGuideTab(tab) {
  activeGuideTab = GUIDE_ORDER.includes(tab) ? tab : "start";
  document.querySelectorAll("[data-guide-tab]").forEach(b => b.classList.toggle("active", b.dataset.guideTab === activeGuideTab));
  document.querySelectorAll("[data-guide-panel]").forEach(p => p.classList.toggle("active", p.dataset.guidePanel === activeGuideTab));
  const i = GUIDE_ORDER.indexOf(activeGuideTab);
  if ($("guidePrevBtn")) $("guidePrevBtn").disabled = i === 0;
  if ($("guideNextBtn")) $("guideNextBtn").textContent = i === GUIDE_ORDER.length - 1 ? "Başla" : "Sonraki";
}
document.querySelectorAll("[data-guide-tab]").forEach(b => b.addEventListener("click", () => setGuideTab(b.dataset.guideTab)));
$("guidePrevBtn")?.addEventListener("click", () => { const i = GUIDE_ORDER.indexOf(activeGuideTab); if (i > 0) setGuideTab(GUIDE_ORDER[i - 1]); });
$("guideNextBtn")?.addEventListener("click", () => { const i = GUIDE_ORDER.indexOf(activeGuideTab); if (i < GUIDE_ORDER.length - 1) setGuideTab(GUIDE_ORDER[i + 1]); else closeModal("guideModalOverlay"); });
document.querySelectorAll(".guide-jump").forEach(b => b.addEventListener("click", () => { closeModal("guideModalOverlay"); const id = b.dataset.jumpTrigger; if (id && $(id)) $(id).click(); }));
$("guideBtn")?.addEventListener("click", () => { setGuideTab("start"); openModal("guideModalOverlay"); });
$("guideDontShowAgain")?.addEventListener("change", (e) => ls.set("sa_guide_seen", !!e.target.checked));

// İthaf Tasarım Stüdyosu & Sinematik Açılış
let selectedGiftAnim = "envelope", selectedGiftTheme = "cream", selectedGiftFrame = "classic", selectedGiftSeal = "crest";
let giftAnimTimers = [], giftParticleRaf = null;
const SEAL_SVGS = {
  crest: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="4"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4"/></svg>`,
  bookmark: `<svg viewBox="0 0 32 32"><path d="M9 5h14v22l-7-5-7 5z"/></svg>`,
  monogram: `<svg viewBox="0 0 32 32"><rect x="4" y="7" width="24" height="18" rx="2"/><path d="M4 9l12 8 12-8"/></svg>`
};
function clearGiftCinemaEffects() {
  giftAnimTimers.forEach(t => clearTimeout(t));
  giftAnimTimers = [];
  if (giftParticleRaf) { cancelAnimationFrame(giftParticleRaf); giftParticleRaf = null; }
}
function setCinemaStep(stepNum, captionText) {
  document.querySelectorAll("#envelopeModalOverlay .cinema-step").forEach(el => el.classList.toggle("active", Number(el.dataset.step) <= stepNum));
  if (captionText && $("cinemaCaption")) $("cinemaCaption").textContent = captionText;
}
function spawnGiftParticles(burst = false) {
  const canvas = $("cinemaParticlesCanvas"); if (!canvas) return;
  const ctx = canvas.getContext("2d"), count = burst ? 58 : 28;
  const particles = Array.from({ length: count }, () => ({
    x: burst ? canvas.width * 0.5 + (Math.random() - 0.5) * 140 : Math.random() * canvas.width,
    y: burst ? canvas.height * 0.55 + (Math.random() - 0.5) * 80 : Math.random() * canvas.height,
    vx: (Math.random() - 0.5) * (burst ? 2.4 : 0.45),
    vy: -(0.35 + Math.random() * (burst ? 2.2 : 0.75)),
    r: 1.2 + Math.random() * 2.4,
    alpha: 0.25 + Math.random() * 0.7,
    life: 1
  }));
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.life -= burst ? 0.009 : 0.003;
      if (p.life <= 0) { p.x = Math.random() * canvas.width; p.y = canvas.height + 10; p.life = 1; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 232, 214, ${p.alpha * p.life})`; ctx.fill();
    });
    giftParticleRaf = requestAnimationFrame(tick);
  };
  tick();
}
function syncGiftPreview() {
  const card = $("giftPreviewCard"); if (!card || !currentQuote) return;
  card.dataset.giftTheme = selectedGiftTheme; card.dataset.frame = selectedGiftFrame; card.dataset.seal = selectedGiftSeal;
  if ($("giftPreviewAnimLabel")) $("giftPreviewAnimLabel").textContent = selectedGiftAnim === "book" ? "Kitap Sayfaları" : "Mühürlü Zarf";
  if ($("giftPreviewStamp")) $("giftPreviewStamp").innerHTML = SEAL_SVGS[selectedGiftSeal] || SEAL_SVGS.crest;
  if ($("giftPreviewQuote")) $("giftPreviewQuote").textContent = `“${currentQuote.metin}”`;
  if ($("giftPreviewAuthor")) $("giftPreviewAuthor").textContent = `— ${currentQuote.kaynak || "Anonim"}`;
  const note = $("giftNoteInput")?.value.trim(), from = $("giftFromInput")?.value.trim();
  if ($("giftPreviewNote")) $("giftPreviewNote").textContent = note ? `“${note}”` : "Kişisel notun burada kartın bir parçası gibi görünür.";
  if ($("giftPreviewFrom")) $("giftPreviewFrom").textContent = `İthaf: ${from || userProfile.nickname || "Satır Arası"}`;
}
document.querySelectorAll("[data-gift-anim]").forEach(b => b.addEventListener("click", () => { selectedGiftAnim = b.dataset.giftAnim; document.querySelectorAll("[data-gift-anim]").forEach(x => x.classList.toggle("active", x.dataset.giftAnim === selectedGiftAnim)); syncGiftPreview(); }));
document.querySelectorAll("[data-gift-theme]").forEach(b => b.addEventListener("click", () => { selectedGiftTheme = b.dataset.giftTheme; document.querySelectorAll("[data-gift-theme]").forEach(x => x.classList.toggle("active", x.dataset.giftTheme === selectedGiftTheme)); syncGiftPreview(); }));
document.querySelectorAll("[data-gift-frame]").forEach(b => b.addEventListener("click", () => { selectedGiftFrame = b.dataset.giftFrame; document.querySelectorAll("[data-gift-frame]").forEach(x => x.classList.toggle("active", x.dataset.giftFrame === selectedGiftFrame)); syncGiftPreview(); }));
document.querySelectorAll("[data-gift-seal]").forEach(b => b.addEventListener("click", () => { selectedGiftSeal = b.dataset.giftSeal; document.querySelectorAll("[data-gift-seal]").forEach(x => x.classList.toggle("active", x.dataset.giftSeal === selectedGiftSeal)); syncGiftPreview(); }));
$("giftFromInput")?.addEventListener("input", syncGiftPreview);
$("giftNoteInput")?.addEventListener("input", syncGiftPreview);

function prepareGiftStage({ quote, anim, theme, seal, from, note }) {
  const ov = $("envelopeModalOverlay"); if (!ov || !quote) return;
  clearGiftCinemaEffects();
  ov.dataset.giftAnim = anim; ov.dataset.giftTheme = theme; ov.dataset.giftPhase = "idle"; ov.classList.remove("opening");
  const sealMarkup = SEAL_SVGS[seal] || SEAL_SVGS.crest, bodyText = note ? `“${note}”` : `“${quote.metin}”`;
  if ($("envelopeKicker")) $("envelopeKicker").textContent = anim === "book" ? "KİTAP İTHAFİ" : "MÜHÜRLÜ ZARF";
  if ($("envelopeSealRing")) $("envelopeSealRing").innerHTML = sealMarkup;
  if ($("bookSealRing")) $("bookSealRing").innerHTML = sealMarkup;
  if ($("envelopeTitle")) $("envelopeTitle").textContent = from ? `${from} sana bir satır bıraktı` : "Sana bir satır bırakıldı";
  if ($("envLetterFrom")) $("envLetterFrom").textContent = from ? `Gönderen: ${from}` : (quote.kaynak || "Satır Arası");
  if ($("envelopeNotePreview")) $("envelopeNotePreview").textContent = bodyText;
  if ($("envLetterSub")) $("envLetterSub").textContent = quote.kaynak ? `Kaynak: ${quote.kaynak}` : "Satır Arası";
  if ($("bookPageKicker")) $("bookPageKicker").textContent = quote.kategori || "İTHAF";
  if ($("bookQuotePreview")) $("bookQuotePreview").textContent = bodyText;
  if ($("bookFromPreview")) $("bookFromPreview").textContent = from ? `— ${from}` : `— ${quote.kaynak || "Anonim"}`;
  setCinemaStep(1, anim === "book" ? "Kapağı arala; cilt ağır ağır açılsın." : "Mühre dokun; kapak kalksın ve mektup süzülsün.");
  spawnGiftParticles(false);
}
function triggerSlowOpen(anim) {
  const ov = $("envelopeModalOverlay"); if (!ov) return;
  clearGiftCinemaEffects(); ov.classList.remove("opening"); void ov.offsetWidth; ov.classList.add("opening"); ov.dataset.giftPhase = "opening";
  spawnGiftParticles(true);
  setCinemaStep(1, anim === "book" ? "Cilt kilidi çözülüyor..." : "Balmumu mühür çözülüyor...");
  giftAnimTimers.push(setTimeout(() => setCinemaStep(2, anim === "book" ? "Kapak ağır ağır yana devriliyor..." : "Zarf kapağı kalkıyor..."), 550));
  giftAnimTimers.push(setTimeout(() => setCinemaStep(3, anim === "book" ? "İthaf sayfası aydınlanıyor." : "Mektup zarfın içinden yükseliyor."), 1650));
}

els.giftBtn?.addEventListener("click", () => { if (!currentQuote) return; $("giftFromInput").value = userProfile.nickname || ""; $("giftNoteInput").value = ""; syncGiftPreview(); openModal("giftModalOverlay"); });
$("previewGiftAnimBtn")?.addEventListener("click", () => { if (!currentQuote) return; prepareGiftStage({ quote: currentQuote, anim: selectedGiftAnim, theme: selectedGiftTheme, seal: selectedGiftSeal, from: $("giftFromInput")?.value.trim() || userProfile.nickname || "", note: $("giftNoteInput")?.value.trim() || "" }); openModal("envelopeModalOverlay"); });
$("copyGiftLinkBtn")?.addEventListener("click", () => { if (!currentQuote) return; const p = new URLSearchParams({ ithaf: String(currentQuote.id), anim: selectedGiftAnim, tema: selectedGiftTheme, cerceve: selectedGiftFrame, muhur: selectedGiftSeal }); const f = $("giftFromInput")?.value.trim(), n = $("giftNoteInput")?.value.trim(); if (f) p.set("kimden", f); if (n) p.set("not", n); navigator.clipboard?.writeText(`${location.origin}${location.pathname}?${p.toString()}`).catch(() => {}); stats.giftCount = (stats.giftCount || 0) + 1; ls.set("sa_stats", stats); closeModal("giftModalOverlay"); alert("İthaf linki kopyalandı!"); });
$("openEnvelopeBtn")?.addEventListener("click", () => triggerSlowOpen("envelope"));
$("openBookBtn")?.addEventListener("click", () => triggerSlowOpen("book"));
$("replayGiftAnimBtn")?.addEventListener("click", () => { const anim = $("envelopeModalOverlay")?.dataset.giftAnim || "envelope"; clearGiftCinemaEffects(); $("envelopeModalOverlay")?.classList.remove("opening"); setCinemaStep(1, "Sahne yeniden hazırlanıyor..."); spawnGiftParticles(false); giftAnimTimers.push(setTimeout(() => triggerSlowOpen(anim), 240)); });

async function loadFirestoreQuotes() { try { const snap = await getDocs(query(collection(db, "alintilar"), orderBy("tarih", "desc"), limit(120))), remote = []; snap.forEach(d => remote.push({ id: d.id, ...d.data() })); if (remote.length) { allQuotes = [...remote, ...varsayilanAlintilar]; filteredQuotes = [...allQuotes]; } } catch {} }
onAuthStateChanged(auth, (u) => { currentUser = u; isAdmin = !!(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()); els.adminBar?.classList.toggle("show", isAdmin); if (isAdmin) loadReportsCount(); if ($("profileModalOverlay")?.classList.contains("open")) renderAuthArea(); });

async function init() {
  applyAppearance(); updateSoundIcon(); updateNavProfileUI(); await loadFirestoreQuotes();
  const p = new URLSearchParams(location.search), profilParam = p.get("profil"), ithafId = p.get("ithaf");
  if (ithafId) {
    const found = allQuotes.find(q => String(q.id) === String(ithafId)) || allQuotes[0];
    renderQuote(found, false);
    const anim = p.get("anim") || "envelope", tema = p.get("tema") || "cream", kimden = p.get("kimden") || "", not = p.get("not") || "", muhur = p.get("muhur") || "crest";
    if (els.dedicationBanner) { els.dedicationBanner.textContent = kimden ? `${kimden} tarafından sana ithaf edildi` : "Sana ithaf edilen bir satır"; els.dedicationBanner.classList.add("show"); }
    prepareGiftStage({ quote: found, anim, theme: tema, seal: muhur, from: kimden, note: not });
    openModal("envelopeModalOverlay");
  } else {
    renderQuote(allQuotes.find(q => q.id === getDailyQuoteId()) || allQuotes[0], false);
  }
  if (profilParam) setTimeout(() => openPublicProfile(profilParam), 350);
  else if (!ls.get("sa_guide_seen", false)) { if ($("guideDontShowAgain")) $("guideDontShowAgain").checked = false; setGuideTab("start"); setTimeout(() => openModal("guideModalOverlay"), 550); }
}
init();

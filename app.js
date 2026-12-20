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
  navAvatarIcon: $("navAvatarIcon"), profileBtnLabel: $("profileBtnLabel"), dedicationBanner: $("dedicationBanner"),
  filterCaption: $("filterCaption")
};

function openModal(id) { $(id)?.classList.add("open"); }
function closeModal(id) { $(id)?.classList.remove("open"); }
document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => {
  if (btn.dataset.close === "envelopeModalOverlay") clearWaxTimers();
  closeModal(btn.dataset.close);
}));
document.querySelectorAll(".modal-overlay").forEach(ov => ov.addEventListener("click", (e) => {
  if (e.target === ov) {
    if (ov.id === "envelopeModalOverlay") clearWaxTimers();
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

function updateFilterCaption(cat) {
  if (!els.filterCaption) return;
  if (cat === "Kurucu") {
    els.filterCaption.textContent = "★ N.A. tarafından seçilen özel satırlar listeleniyor.";
    els.filterCaption.classList.add("na-mode");
  } else if (cat === "Tümü") {
    els.filterCaption.textContent = "Tüm satırlar arasında rastgele dolaşıyorsun.";
    els.filterCaption.classList.remove("na-mode");
  } else {
    els.filterCaption.textContent = `${cat} kategorisindeki satırlar gösteriliyor.`;
    els.filterCaption.classList.remove("na-mode");
  }
}

function applyFilter(cat) {
  activeCategory = cat;
  document.querySelectorAll(".filter-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === cat));
  updateFilterCaption(cat);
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

const STORY_PALETTES = {
  light:    { bg: "#f6f4f0", card: "#ffffff", border: "#e8e3dc", ink: "#2b2927", muted: "#78736e", accent: "#8c5e58", pill: "#f4ecea" },
  pink:     { bg: "#f6e7e4", card: "#fffbfa", border: "#ead3ce", ink: "#3b2826", muted: "#8a6c68", accent: "#a85d56", pill: "#f2dbd7" },
  dark:     { bg: "#181615", card: "#221f1d", border: "#342f2c", ink: "#f0ece6", muted: "#a69e96", accent: "#c48a82", pill: "#312523" },
  sepia:    { bg: "#efe6d5", card: "#f8f2e4", border: "#dfd1bc", ink: "#3b2f24", muted: "#7d6a58", accent: "#8c5a3c", pill: "#ebd9c5" },
  sage:     { bg: "#eef2ee", card: "#fafcfa", border: "#d6e0d8", ink: "#253027", muted: "#657568", accent: "#4e6e58", pill: "#e1ebe3" },
  midnight: { bg: "#101724", card: "#172133", border: "#25334d", ink: "#e8eef7", muted: "#94a3b8", accent: "#7aa2f7", pill: "#22304a" }
};
function getStoryFontFamily() {
  const font = document.body.dataset.font || "lora";
  if (font === "typewriter") return '"Courier Prime", monospace';
  if (font === "modern") return '"Inter", sans-serif';
  return '"Lora", Georgia, serif';
}
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrapCanvasLines(ctx, text, maxWidth) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean), lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) current = test;
    else { if (current) lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines;
}
async function renderStoryImage(quote) {
  const canvas = $("storyCanvas"); if (!canvas || !quote) return null;
  if (document.fonts?.ready) await document.fonts.ready.catch(() => {});
  const themeKey = ls.get("sa_theme", document.body.dataset.theme || "light");
  const pal = STORY_PALETTES[themeKey] || STORY_PALETTES.light;
  const quoteFont = getStoryFontFamily();
  const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = pal.muted; ctx.font = '500 32px "Inter", sans-serif'; ctx.textAlign = "center"; ctx.fillText("SATIR ARASI", W / 2, 190);
  const cardX = 84, cardY = 360, cardW = W - cardX * 2, cardH = 1140;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.10)"; ctx.shadowBlur = 44; ctx.shadowOffsetY = 18;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 44); ctx.fillStyle = pal.card; ctx.fill(); ctx.restore();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 44); ctx.strokeStyle = pal.border; ctx.lineWidth = 3; ctx.stroke();
  const catText = String(quote.kategori || "Satır Arası").toUpperCase();
  ctx.font = '600 26px "Inter", sans-serif';
  const pillW = Math.max(180, ctx.measureText(catText).width + 72), pillX = (W - pillW) / 2, pillY = cardY + 105;
  roundRectPath(ctx, pillX, pillY, pillW, 62, 31); ctx.fillStyle = pal.pill; ctx.fill();
  ctx.fillStyle = pal.accent; ctx.fillText(catText, W / 2, pillY + 41);
  const text = `“${quote.metin}”`, fontSize = text.length > 220 ? 44 : text.length > 130 ? 52 : 60;
  ctx.font = `italic ${fontSize}px ${quoteFont}`; ctx.fillStyle = pal.ink;
  const lines = wrapCanvasLines(ctx, text, cardW - 150), lineHeight = fontSize * 1.55;
  let cursorY = cardY + (cardH - lines.length * lineHeight) / 2 - 20;
  for (const line of lines) { ctx.fillText(line, W / 2, cursorY); cursorY += lineHeight; }
  ctx.fillStyle = pal.muted; ctx.font = `italic 36px ${quoteFont}`; ctx.fillText(`— ${quote.kaynak || "Anonim"}`, W / 2, cardY + cardH - 125);
  ctx.fillStyle = pal.muted; ctx.font = '400 26px "Inter", sans-serif'; ctx.fillText("satir-arasi", W / 2, H - 140);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
function downloadStoryBlob(blob, themeKey) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = `satir-arasi-${themeKey}-story.png`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
els.shareBtn?.addEventListener("click", async () => {
  if (!currentQuote) return;
  const themeKey = ls.get("sa_theme", document.body.dataset.theme || "light");
  const blob = await renderStoryImage(currentQuote); if (!blob) return;
  const file = new File([blob], `satir-arasi-${themeKey}-story.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err?.name === "AbortError") return; }
  }
  downloadStoryBlob(blob, themeKey);
});

$("guideBtn")?.addEventListener("click", () => openModal("guideModalOverlay"));

let selectedGiftTheme = "cream";
let waxTimers = [];
function clearWaxTimers() { waxTimers.forEach(t => clearTimeout(t)); waxTimers = []; }

document.querySelectorAll("[data-gift-theme]").forEach(btn => {
  btn.addEventListener("click", () => {
    selectedGiftTheme = btn.dataset.giftTheme;
    document.querySelectorAll("[data-gift-theme]").forEach(b => b.classList.toggle("active", b.dataset.giftTheme === selectedGiftTheme));
  });
});

function syncFlipButtonText() {
  const ov = $("envelopeModalOverlay"), btn = $("flipSheetBtn");
  if (!ov || !btn) return;
  btn.textContent = ov.classList.contains("sheet-flipped") ? "Ön Yüzü Gör" : "Arkasını Çevir";
}

function prepareGiftStage({ quote, theme, from, note }) {
  const ov = $("envelopeModalOverlay"); if (!ov || !quote) return;
  clearWaxTimers();
  ov.dataset.theme = theme || "cream";
  ov.classList.remove("opening", "sheet-flipped");
  const senderName = (from || "").trim() || "Anonim";
  const noteText = (note || "").trim() || "Bu mektup için özel bir not bırakılmadı.";

  if ($("flipSheetBtn")) $("flipSheetBtn").style.display = "none";
  if ($("letterFromLabel")) $("letterFromLabel").textContent = `${senderName} sana bir mektup bıraktı`;
  if ($("letterCategory")) $("letterCategory").textContent = quote.kategori || "Satır Arası";
  if ($("letterSender")) $("letterSender").textContent = `Kimden: ${senderName}`;
  if ($("envelopeNotePreview")) $("envelopeNotePreview").textContent = `“${quote.metin}”`;
  if ($("letterSource")) $("letterSource").textContent = `— ${quote.kaynak || "Anonim"}`;
  if ($("letterBackNote")) $("letterBackNote").textContent = noteText;
  if ($("letterBackSender")) $("letterBackSender").textContent = senderName;
  if ($("letterHint")) $("letterHint").textContent = "Zarfı açmak için bas";
  syncFlipButtonText();
}

function breakWaxAndOpen() {
  const ov = $("envelopeModalOverlay"); if (!ov) return;
  clearWaxTimers();
  ov.classList.remove("opening", "sheet-flipped");
  if ($("flipSheetBtn")) $("flipSheetBtn").style.display = "none";
  void ov.offsetWidth;
  ov.classList.add("opening");
  if ($("letterHint")) $("letterHint").textContent = "Zarf açılıyor...";
  waxTimers.push(setTimeout(() => {
    if ($("flipSheetBtn")) $("flipSheetBtn").style.display = "inline-flex";
    syncFlipButtonText();
    if ($("letterHint")) $("letterHint").textContent = "Kâğıda basarak arkasındaki notu ve ismi oku";
  }, 1750));
}

function toggleSheetFlip() {
  const ov = $("envelopeModalOverlay");
  if (!ov || !ov.classList.contains("opening")) return;
  ov.classList.toggle("sheet-flipped");
  syncFlipButtonText();
}

els.giftBtn?.addEventListener("click", () => {
  if (!currentQuote) return;
  $("giftFromInput").value = userProfile.nickname || "";
  $("giftNoteInput").value = "";
  openModal("giftModalOverlay");
});
$("previewGiftAnimBtn")?.addEventListener("click", () => {
  if (!currentQuote) return;
  prepareGiftStage({ quote: currentQuote, theme: selectedGiftTheme, from: $("giftFromInput")?.value.trim() || userProfile.nickname || "", note: $("giftNoteInput")?.value.trim() || "" });
  openModal("envelopeModalOverlay");
});
$("copyGiftLinkBtn")?.addEventListener("click", () => {
  if (!currentQuote) return;
  const params = new URLSearchParams({ ithaf: String(currentQuote.id), tema: selectedGiftTheme });
  const from = $("giftFromInput")?.value.trim(), note = $("giftNoteInput")?.value.trim();
  if (from) params.set("kimden", from);
  if (note) params.set("not", note);
  navigator.clipboard?.writeText(`${location.origin}${location.pathname}?${params.toString()}`).catch(() => {});
  stats.giftCount = (stats.giftCount || 0) + 1; ls.set("sa_stats", stats);
  closeModal("giftModalOverlay");
  alert("Mektup linki kopyalandı.");
});
$("openEnvelopeBtn")?.addEventListener("click", breakWaxAndOpen);
$("waxSheet")?.addEventListener("click", toggleSheetFlip);
$("flipSheetBtn")?.addEventListener("click", toggleSheetFlip);
$("replayLetterBtn")?.addEventListener("click", () => {
  const ov = $("envelopeModalOverlay"); if (!ov) return;
  clearWaxTimers(); ov.classList.remove("opening", "sheet-flipped");
  if ($("flipSheetBtn")) $("flipSheetBtn").style.display = "none";
  waxTimers.push(setTimeout(breakWaxAndOpen, 220));
});

async function loadFirestoreQuotes() { try { const snap = await getDocs(query(collection(db, "alintilar"), orderBy("tarih", "desc"), limit(120))), remote = []; snap.forEach(d => remote.push({ id: d.id, ...d.data() })); if (remote.length) { allQuotes = [...remote, ...varsayilanAlintilar]; filteredQuotes = [...allQuotes]; } } catch {} }
onAuthStateChanged(auth, (u) => { currentUser = u; isAdmin = !!(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()); els.adminBar?.classList.toggle("show", isAdmin); if (isAdmin) loadReportsCount(); if ($("profileModalOverlay")?.classList.contains("open")) renderAuthArea(); });

async function init() {
  applyAppearance(); updateSoundIcon(); updateNavProfileUI(); updateFilterCaption(activeCategory); await loadFirestoreQuotes();
  const p = new URLSearchParams(location.search), profilParam = p.get("profil"), ithafId = p.get("ithaf");
  if (ithafId) {
    const found = allQuotes.find(q => String(q.id) === String(ithafId)) || allQuotes[0];
    renderQuote(found, false);
    const tema = p.get("tema") || "cream", kimden = p.get("kimden") || "", not = p.get("not") || "";
    if (els.dedicationBanner) { els.dedicationBanner.textContent = kimden ? `${kimden} tarafından sana ithaf edildi` : "Sana ithaf edilen bir satır"; els.dedicationBanner.classList.add("show"); }
    prepareGiftStage({ quote: found, theme: tema, from: kimden, note: not });
    openModal("envelopeModalOverlay");
  } else {
    renderQuote(allQuotes.find(q => q.id === getDailyQuoteId()) || allQuotes[0], false);
  }
  if (profilParam) setTimeout(() => openPublicProfile(profilParam), 350);
}
init();

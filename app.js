import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, serverTimestamp, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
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

// ======================================================
// 2. DURUM (STATE) VE YEREL VERİLER
// ======================================================
let allQuotes = [...varsayilanAlintilar];
let filteredQuotes = [...allQuotes];
let currentQuote = null;
let historyStack = [];
let activeCategory = "Tümü";
let currentUser = null;
let isAdmin = false;
let replyingTo = null;
let activeProfileTab = "favs";
let activeSearchTab = "quotes";
let activePublicProfile = null;

const ls = {
  get: (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

let userProfile = ls.get("sa_profile", {
  nickname: "",
  bio: "",
  avatar: "",
  anonOpen: true
});
let favIds = ls.get("sa_favs", []);
let myCollections = ls.get("sa_cols", [{ id: "col-1", name: "Favori Satırlarım", items: [] }]);
let stats = ls.get("sa_stats", { readCount: 0, catCounts: {}, streak: 1, lastDay: "", commentCount: 0, giftCount: 0 });
let soundEnabled = ls.get("sa_sound", true);

const BAD_WORDS = ["salak", "aptal", "gerizekalı", "mal", "orospu", "piç", "siktir", "amk", "aq", "yavşak", "şerefsiz"];
const containsProfanity = (txt) => BAD_WORDS.some(w => txt.toLowerCase().includes(w));

// ======================================================
// 3. DOM ELEMENTLERİ
// ======================================================
const $ = (id) => document.getElementById(id);

const els = {
  greetingLine: $("greetingLine"),
  brandHome: $("brandHome"),
  mainCard: $("mainCard"),
  quoteWrapper: $("quoteWrapper"),
  category: $("category"),
  dailyBadge: $("dailyBadge"),
  featuredBadge: $("featuredBadge"),
  quoteText: $("quoteText"),
  quoteAuthor: $("quoteAuthor"),
  likeBtn: $("likeBtn"),
  heartIcon: $("heartIcon"),
  likeCount: $("likeCount"),
  dynamicReactions: $("dynamicReactions"),
  addEmojiBtn: $("addEmojiBtn"),
  emojiPopover: $("emojiPopover"),
  customEmojiInput: $("customEmojiInput"),
  customEmojiSubmit: $("customEmojiSubmit"),
  toggleCommentsBtn: $("toggleCommentsBtn"),
  commentCount: $("commentCount"),
  commentsDrawer: $("commentsDrawer"),
  closeCommentsBtn: $("closeCommentsBtn"),
  commentsList: $("commentsList"),
  replyingBar: $("replyingBar"),
  replyingText: $("replyingText"),
  cancelReplyBtn: $("cancelReplyBtn"),
  commentForm: $("commentForm"),
  commentTextInput: $("commentTextInput"),
  prevQuoteBtn: $("prevQuoteBtn"),
  newQuoteBtn: $("newQuoteBtn"),
  shareBtn: $("shareBtn"),
  giftBtn: $("giftBtn"),
  copyBtn: $("copyBtn"),
  openModalBtn: $("openModalBtn"),
  footerCounter: $("footerCounter"),
  streakCounter: $("streakCounter"),
  adminBar: $("adminBar"),
  adminFeaturedBtn: $("adminFeaturedBtn"),
  adminEditBtn: $("adminEditBtn"),
  adminDeleteBtn: $("adminDeleteBtn"),
  reportsBtn: $("reportsBtn"),
  reportsCount: $("reportsCount"),
  soundBtn: $("soundBtn"),
  navAvatar: $("navAvatar"),
  navAvatarIcon: $("navAvatarIcon"),
  profileBtnLabel: $("profileBtnLabel"),
  dedicationBanner: $("dedicationBanner")
};

// ======================================================
// 4. YARDIMCI FONKSİYONLAR (SES, MODAL, TARİH, TEMA)
// ======================================================
function openModal(id) { $(id)?.classList.add("open"); }
function closeModal(id) { $(id)?.classList.remove("open"); }

document.querySelectorAll("[data-close]").forEach(btn => {
  btn.addEventListener("click", () => closeModal(btn.dataset.close));
});
document.querySelectorAll(".modal-overlay").forEach(ov => {
  ov.addEventListener("click", (e) => { if (e.target === ov) ov.classList.remove("open"); });
});

function playPaperSound() {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch {}
}

function updateSoundIcon() {
  if (!els.soundBtn) return;
  els.soundBtn.innerHTML = soundEnabled
    ? `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`
    : `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
}
els.soundBtn?.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  ls.set("sa_sound", soundEnabled);
  updateSoundIcon();
});

function applyAppearance() {
  const theme = ls.get("sa_theme", "light");
  const font = ls.get("sa_font", "lora");
  const navMode = ls.get("sa_nav_mode", "classic");
  document.body.dataset.theme = theme;
  document.body.dataset.font = font;
  document.body.dataset.navMode = navMode;

  document.querySelectorAll("[data-set-theme]").forEach(b => b.classList.toggle("active", b.dataset.setTheme === theme));
  document.querySelectorAll("[data-set-font]").forEach(b => b.classList.toggle("active", b.dataset.setFont === font));
  document.querySelectorAll("[data-set-nav]").forEach(b => b.classList.toggle("active", b.dataset.setNav === navMode));
}

$("appearanceBtn")?.addEventListener("click", () => openModal("appearanceModalOverlay"));
document.querySelectorAll("[data-set-theme]").forEach(b => b.addEventListener("click", () => { ls.set("sa_theme", b.dataset.setTheme); applyAppearance(); }));
document.querySelectorAll("[data-set-font]").forEach(b => b.addEventListener("click", () => { ls.set("sa_font", b.dataset.setFont); applyAppearance(); }));
document.querySelectorAll("[data-set-nav]").forEach(b => b.addEventListener("click", () => { ls.set("sa_nav_mode", b.dataset.setNav); applyAppearance(); }));

function updateGreetingAndStreak() {
  const h = new Date().getHours();
  const greet = h < 6 ? "Gece okuru hoş geldin" : h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
  if (els.greetingLine) {
    els.greetingLine.textContent = userProfile.nickname ? `${greet}, ${userProfile.nickname}` : greet;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (stats.lastDay !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    stats.streak = stats.lastDay === yesterday ? (stats.streak || 0) + 1 : 1;
    stats.lastDay = today;
    ls.set("sa_stats", stats);
  }
  if (els.streakCounter) {
    els.streakCounter.textContent = `${stats.streak} günlük okuma serisi`;
  }
}

// ======================================================
// 5. KART GÖSTERİMİ, FİLTRE, ŞARKI LİNKİ VE SWIPE
// ======================================================
function getDailyQuoteId() {
  const d = new Date();
  const seed = d.getFullYear() * 1000 + (d.getMonth() + 1) * 40 + d.getDate();
  return allQuotes[seed % allQuotes.length]?.id;
}

function applyFilter(cat) {
  activeCategory = cat;
  document.querySelectorAll(".filter-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === cat));
  if (cat === "Tümü") filteredQuotes = [...allQuotes];
  else if (cat === "Kurucu") filteredQuotes = allQuotes.filter(q => q.kurucuSecimi);
  else filteredQuotes = allQuotes.filter(q => q.kategori === cat);
  if (!filteredQuotes.length) filteredQuotes = [...allQuotes];
  showRandomQuote();
}

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", () => applyFilter(btn.dataset.cat));
});

function getSongListenLabel(url) {
  if (!url || !/^https?:\/\//i.test(url.trim())) return null;
  const lower = url.trim().toLowerCase();
  if (lower.includes("spotify.com") || lower.includes("spotify:")) return "♪ Spotify'da Dinle";
  if (lower.includes("youtube.com") || lower.includes("youtu.be") || lower.includes("music.youtube.com")) return "♪ YouTube'da Dinle";
  return "♪ Şarkıyı Dinle";
}

function renderSongBadge(q) {
  if (!els.quoteWrapper) return;
  let box = $("songListenBox");
  const label = getSongListenLabel(q.sarkiUrl);
  if (!label) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement("div");
    box.id = "songListenBox";
    box.style.marginTop = "10px";
    els.quoteWrapper.appendChild(box);
  }
  box.innerHTML = `<a href="${q.sarkiUrl.trim()}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:6px 12px;font-size:0.8rem;">${label}</a>`;
}

function renderQuote(q, pushHistory = true) {
  if (!q) return;
  if (pushHistory && currentQuote && currentQuote.id !== q.id) {
    historyStack.push(currentQuote);
    if (els.prevQuoteBtn) els.prevQuoteBtn.disabled = false;
  }
  currentQuote = q;

  stats.readCount = (stats.readCount || 0) + 1;
  stats.catCounts[q.kategori] = (stats.catCounts[q.kategori] || 0) + 1;
  ls.set("sa_stats", stats);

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

function showRandomQuote() {
  playPaperSound();
  const pool = filteredQuotes.length > 1 ? filteredQuotes.filter(q => q.id !== currentQuote?.id) : filteredQuotes;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  renderQuote(pick, true);
}

els.newQuoteBtn?.addEventListener("click", showRandomQuote);
els.prevQuoteBtn?.addEventListener("click", () => {
  if (!historyStack.length) return;
  const prev = historyStack.pop();
  els.prevQuoteBtn.disabled = historyStack.length === 0;
  playPaperSound();
  renderQuote(prev, false);
});

let swipeStartX = 0;
let swipeDeltaX = 0;
let swipeActive = false;

function startSwipe(x, target) {
  if (document.body.dataset.navMode !== "swipe") return;
  if (target && target.closest("button, input, textarea, select, a")) return;
  swipeActive = true;
  swipeStartX = x;
  swipeDeltaX = 0;
  els.mainCard?.classList.add("swiping");
}

function moveSwipe(x) {
  if (!swipeActive || !els.mainCard) return;
  swipeDeltaX = x - swipeStartX;
  els.mainCard.style.transform = `translateX(${swipeDeltaX * 0.45}px) rotate(${swipeDeltaX * 0.02}deg)`;
}

function endSwipe() {
  if (!swipeActive) return;
  swipeActive = false;
  if (els.mainCard) {
    els.mainCard.classList.remove("swiping");
    els.mainCard.style.transform = "";
  }
  if (swipeDeltaX < -70) showRandomQuote();
  else if (swipeDeltaX > 70) historyStack.length > 0 ? els.prevQuoteBtn?.click() : showRandomQuote();
  swipeDeltaX = 0;
}

els.mainCard?.addEventListener("touchstart", (e) => { if (e.touches.length === 1) startSwipe(e.touches[0].clientX, e.target); }, { passive: true });
els.mainCard?.addEventListener("touchmove", (e) => { if (e.touches.length === 1) moveSwipe(e.touches[0].clientX); }, { passive: true });
els.mainCard?.addEventListener("touchend", endSwipe);
els.mainCard?.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") startSwipe(e.clientX, e.target); });
window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && swipeActive) moveSwipe(e.clientX); });
window.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse" && swipeActive) endSwipe(); });

// ======================================================
// 6. BEĞENİ, TEPKİLER VE YORUMLAR
// ======================================================
function renderReactions(q) {
  if (!els.dynamicReactions) return;
  els.dynamicReactions.innerHTML = "";
  const tepkiler = q.tepkiler || {};
  Object.entries(tepkiler).forEach(([emoji, count]) => {
    if (count <= 0) return;
    const btn = document.createElement("button");
    btn.className = "react-btn";
    btn.textContent = `${emoji} ${count}`;
    btn.addEventListener("click", () => addReaction(emoji));
    els.dynamicReactions.appendChild(btn);
  });
}

async function addReaction(emoji) {
  if (!currentQuote || !emoji) return;
  currentQuote.tepkiler = currentQuote.tepkiler || {};
  currentQuote.tepkiler[emoji] = (currentQuote.tepkiler[emoji] || 0) + 1;
  renderReactions(currentQuote);
  els.emojiPopover?.classList.remove("open");
  try {
    if (!currentQuote.id.startsWith("def-")) {
      await updateDoc(doc(db, "alintilar", currentQuote.id), { [`tepkiler.${emoji}`]: increment(1) });
    }
  } catch {}
}

els.likeBtn?.addEventListener("click", async () => {
  if (!currentQuote) return;
  const idx = favIds.indexOf(currentQuote.id);
  const adding = idx === -1;
  if (adding) { favIds.push(currentQuote.id); currentQuote.begeni = (currentQuote.begeni || 0) + 1; }
  else { favIds.splice(idx, 1); currentQuote.begeni = Math.max(0, (currentQuote.begeni || 1) - 1); }
  ls.set("sa_favs", favIds);
  els.likeBtn.classList.toggle("liked", adding);
  if (els.heartIcon) els.heartIcon.textContent = adding ? "♥" : "♡";
  if (els.likeCount) els.likeCount.textContent = currentQuote.begeni;
  try {
    if (!currentQuote.id.startsWith("def-")) {
      await updateDoc(doc(db, "alintilar", currentQuote.id), { begeni: increment(adding ? 1 : -1) });
    }
  } catch {}
});

els.addEmojiBtn?.addEventListener("click", (e) => { e.stopPropagation(); els.emojiPopover?.classList.toggle("open"); });
document.addEventListener("click", (e) => { if (!e.target.closest(".reactions-wrap")) els.emojiPopover?.classList.remove("open"); });
document.querySelectorAll(".emoji-opt").forEach(b => b.addEventListener("click", () => addReaction(b.dataset.emoji)));
els.customEmojiSubmit?.addEventListener("click", () => {
  const val = els.customEmojiInput?.value.trim();
  if (val) { addReaction(val); els.customEmojiInput.value = ""; }
});

els.toggleCommentsBtn?.addEventListener("click", () => {
  els.commentsDrawer?.classList.toggle("open");
  if (els.commentsDrawer?.classList.contains("open") && currentQuote) loadComments(currentQuote.id);
});
els.closeCommentsBtn?.addEventListener("click", () => els.commentsDrawer?.classList.remove("open"));
els.cancelReplyBtn?.addEventListener("click", () => { replyingTo = null; els.replyingBar?.classList.remove("show"); });

async function loadComments(quoteId) {
  if (!els.commentsList) return;
  els.commentsList.innerHTML = `<p class="empty-msg">Yorumlar yükleniyor...</p>`;
  try {
    const q = query(collection(db, "yorumlar"), where("quoteId", "==", quoteId), orderBy("tarih", "asc"));
    const snap = await getDocs(q);
    if (snap.empty) { els.commentsList.innerHTML = `<p class="empty-msg">İlk yorumu sen bırak.</p>`; return; }
    els.commentsList.innerHTML = "";
    snap.forEach(d => {
      const c = d.data();
      const div = document.createElement("div");
      div.className = "comment-item";
      div.innerHTML = `
        ${c.yanitlanan ? `<div class="comment-reply-tag">↳ ${c.yanitlanan} yanıtlandı</div>` : ""}
        <div class="comment-head">
          <strong>${c.yazar || "Anonim"}</strong>
          <div class="comment-actions"><button type="button" class="text-link-btn reply-btn">Yanıtla</button></div>
        </div>
        <div class="comment-body"></div>`;
      div.querySelector(".comment-body").textContent = c.metin;
      div.querySelector(".reply-btn").addEventListener("click", () => {
        replyingTo = c.yazar || "Anonim";
        if (els.replyingText) els.replyingText.textContent = `${replyingTo} kişisine yanıt veriliyor`;
        els.replyingBar?.classList.add("show");
        els.commentTextInput?.focus();
      });
      els.commentsList.appendChild(div);
    });
  } catch {
    els.commentsList.innerHTML = `<p class="empty-msg">Henüz yorum yok.</p>`;
  }
}

els.commentForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentQuote || !els.commentTextInput) return;
  const metin = els.commentTextInput.value.trim();
  if (!metin) return;
  const yazar = userProfile.nickname || currentUser?.displayName || "Anonim";
  els.commentTextInput.value = "";
  try {
    await addDoc(collection(db, "yorumlar"), {
      quoteId: currentQuote.id, yazar, metin, yanitlanan: replyingTo || "", tarih: serverTimestamp()
    });
    stats.commentCount = (stats.commentCount || 0) + 1;
    ls.set("sa_stats", stats);
    replyingTo = null;
    els.replyingBar?.classList.remove("show");
    currentQuote.yorumSayisi = (currentQuote.yorumSayisi || 0) + 1;
    if (els.commentCount) els.commentCount.textContent = currentQuote.yorumSayisi;
    loadComments(currentQuote.id);
  } catch {
    alert("Yorum gönderilemedi.");
  }
});

// ======================================================
// 7. PROFİL, AVATAR, SEVİYELİ ROZETLER & ANONİM KUTU
// ======================================================
function updateNavProfileUI() {
  if (els.profileBtnLabel) els.profileBtnLabel.textContent = userProfile.nickname || "Profil";
  if (userProfile.avatar && els.navAvatar) {
    els.navAvatar.src = userProfile.avatar;
    els.navAvatar.classList.add("show");
    if (els.navAvatarIcon) els.navAvatarIcon.style.display = "none";
  } else {
    els.navAvatar?.classList.remove("show");
    if (els.navAvatarIcon) els.navAvatarIcon.style.display = "block";
  }
  updateGreetingAndStreak();
}

$("avatarFileInput")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 160; c.height = 160;
      const ctx = c.getContext("2d");
      const min = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, 160, 160);
      userProfile.avatar = c.toDataURL("image/jpeg", 0.78);
      renderAvatarPreview();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

function renderAvatarPreview() {
  const box = $("avatarPreview");
  if (!box) return;
  const initial = (userProfile.nickname || "?").slice(0, 1).toUpperCase();
  const input = $("avatarFileInput");
  box.innerHTML = userProfile.avatar ? `<img src="${userProfile.avatar}" alt="">` : `<span>${initial}</span>`;
  if (input) box.appendChild(input);
}

function computeBadges(myQuotesCount, totalLikes, commentCount) {
  return [
    {
      title: myQuotesCount >= 25 ? "Altın Kalem" : myQuotesCount >= 10 ? "Gümüş Kalem" : "Bronz Kalem",
      cur: myQuotesCount, target: myQuotesCount >= 10 ? 25 : myQuotesCount >= 3 ? 10 : 3,
      unit: "paylaşım", unlocked: myQuotesCount >= 3
    },
    {
      title: totalLikes >= 50 ? "İlham Kaynağı" : "Ufak Kıvılcım",
      cur: totalLikes, target: totalLikes >= 5 ? 50 : 5, unit: "beğeni", unlocked: totalLikes >= 5
    },
    { title: "Söz Dostu", cur: commentCount, target: 15, unit: "yorum", unlocked: commentCount >= 15 }
  ];
}

function renderBadgesGrid(container, myQuotesCount, totalLikes, commentCount) {
  if (!container) return;
  const list = computeBadges(myQuotesCount, totalLikes, commentCount);
  container.innerHTML = list.map(b => {
    const pct = Math.min(100, Math.round((b.cur / b.target) * 100));
    return `
      <div class="badge-card ${b.unlocked ? "unlocked" : ""}">
        <div class="badge-title">${b.unlocked ? "✦ " : ""}${b.title}</div>
        <div class="badge-sub">${b.cur}/${b.target} ${b.unit}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>`;
  }).join("");
}

$("saveProfileBtn")?.addEventListener("click", async () => {
  const nick = $("nicknameInput")?.value.trim().replace(/\s+/g, "").slice(0, 24);
  const bio = $("bioInput")?.value.trim().slice(0, 120) || "";
  if (!nick) { alert("Lütfen bir takma ad yaz."); return; }
  userProfile.nickname = nick;
  userProfile.bio = bio;
  ls.set("sa_profile", userProfile);
  updateNavProfileUI();
  renderAvatarPreview();
  try {
    await setDoc(doc(db, "okurlar", nick.toLowerCase()), {
      nickname: nick, bio, avatar: userProfile.avatar || "", anonOpen: userProfile.anonOpen !== false,
      uid: currentUser?.uid || "", guncelleme: serverTimestamp()
    }, { merge: true });
    alert("Profilin kaydedildi!");
  } catch {
    alert("Profilin bu cihaza kaydedildi.");
  }
});

$("copyProfileLinkBtn")?.addEventListener("click", () => {
  if (!userProfile.nickname) { alert("Önce bir takma ad belirleyip Profili Kaydet'e bas."); return; }
  const url = `${location.origin}${location.pathname}?profil=${encodeURIComponent(userProfile.nickname)}`;
  navigator.clipboard.writeText(url);
  alert("Paylaşılabilir profil linkin kopyalandı!");
});

$("profileBtn")?.addEventListener("click", () => {
  if ($("nicknameInput")) $("nicknameInput").value = userProfile.nickname || "";
  if ($("bioInput")) $("bioInput").value = userProfile.bio || "";
  renderAvatarPreview();
  checkWrappedBanner();

  const myQuotes = allQuotes.filter(q => q.ekleyen && userProfile.nickname && q.ekleyen.toLowerCase() === userProfile.nickname.toLowerCase());
  const totalLikes = myQuotes.reduce((s, q) => s + (q.begeni || 0), 0);
  renderBadgesGrid($("badgesGrid"), myQuotes.length, totalLikes, stats.commentCount || 0);

  if ($("profileFavCount")) $("profileFavCount").textContent = favIds.length;
  if ($("profileMineCount")) $("profileMineCount").textContent = myQuotes.length;
  if ($("profileColCount")) $("profileColCount").textContent = myCollections.length;

  renderAuthArea();
  renderProfileTab(activeProfileTab);
  openModal("profileModalOverlay");
});

function renderAuthArea() {
  const area = $("profileAuthArea");
  if (!area) return;
  if (currentUser) {
    area.innerHTML = `<div class="switch-row"><span>Giriş yapıldı: <strong>${currentUser.email}</strong></span><button type="button" class="text-link-btn" id="logoutBtn">Çıkış</button></div>`;
    $("logoutBtn")?.addEventListener("click", () => signOut(auth));
  } else {
    area.innerHTML = `<button type="button" class="btn-secondary" id="googleLoginBtn" style="width:100%;justify-content:center;">Google ile Giriş Yap</button>`;
    $("googleLoginBtn")?.addEventListener("click", () => signInWithPopup(auth, provider).catch(() => {}));
  }
}

["Favs", "Mine", "Cols", "Inbox"].forEach(t => {
  $(`tab${t}`)?.addEventListener("click", () => {
    activeProfileTab = t.toLowerCase();
    ["Favs", "Mine", "Cols", "Inbox"].forEach(x => $(`tab${x}`)?.classList.toggle("active", x === t));
    renderProfileTab(activeProfileTab);
  });
});

async function renderProfileTab(tab) {
  const box = $("profileListContent");
  if (!box) return;
  if (tab === "favs") {
    const list = allQuotes.filter(q => favIds.includes(q.id));
    box.innerHTML = list.length ? "" : `<p class="empty-msg">Henüz beğendiğin bir satır yok.</p>`;
    list.forEach(q => box.appendChild(createQuoteListItem(q, "profileModalOverlay")));
  } else if (tab === "mine") {
    const list = allQuotes.filter(q => q.ekleyen && userProfile.nickname && q.ekleyen.toLowerCase() === userProfile.nickname.toLowerCase());
    box.innerHTML = list.length ? "" : `<p class="empty-msg">Henüz eklediğin bir satır yok.</p>`;
    list.forEach(q => box.appendChild(createQuoteListItem(q, "profileModalOverlay")));
  } else if (tab === "cols") {
    box.innerHTML = "";
    myCollections.forEach(c => {
      const div = document.createElement("div");
      div.className = "list-item";
      div.innerHTML = `<div class="list-item-text">${c.name}</div><div class="list-item-meta"><span>${c.items.length} satır</span></div>`;
      box.appendChild(div);
    });
  } else if (tab === "inbox") {
    box.innerHTML = `
      <div class="switch-row">
        <span>Anonim satır alımı: <strong>${userProfile.anonOpen !== false ? "Açık" : "Kapalı"}</strong></span>
        <button type="button" class="btn-secondary" id="toggleAnonBtn" style="padding:4px 10px;font-size:0.76rem;">${userProfile.anonOpen !== false ? "Kapat" : "Aç"}</button>
      </div>
      <div id="inboxItems"><p class="empty-msg">Gelen kutusu yükleniyor...</p></div>`;
    $("toggleAnonBtn")?.addEventListener("click", async () => {
      userProfile.anonOpen = userProfile.anonOpen === false;
      ls.set("sa_profile", userProfile);
      if (userProfile.nickname) {
        try { await setDoc(doc(db, "okurlar", userProfile.nickname.toLowerCase()), { anonOpen: userProfile.anonOpen }, { merge: true }); } catch {}
      }
      renderProfileTab("inbox");
    });
    if (!userProfile.nickname) { if ($("inboxItems")) $("inboxItems").innerHTML = `<p class="empty-msg">Gelen kutusu için önce bir takma ad kaydet.</p>`; return; }
    try {
      const q = query(collection(db, "anonimMesajlar"), where("hedef", "==", userProfile.nickname.toLowerCase()));
      const snap = await getDocs(q);
      if ($("profileInboxCount")) $("profileInboxCount").textContent = snap.size;
      if (snap.empty) { if ($("inboxItems")) $("inboxItems").innerHTML = `<p class="empty-msg">Henüz anonim bir satır gelmedi. Profil linkini arkadaşlarınla paylaş!</p>`; return; }
      if ($("inboxItems")) $("inboxItems").innerHTML = "";
      snap.forEach(d => {
        const m = d.data();
        const div = document.createElement("div");
        div.className = "list-item";
        div.style.cursor = "default";
        div.innerHTML = `<div class="list-item-text"></div><div class="list-item-meta"><span>Anonim</span><button type="button" class="text-link-btn del-anon">Sil</button></div>`;
        div.querySelector(".list-item-text").textContent = `“${m.metin}”`;
        div.querySelector(".del-anon").addEventListener("click", async () => {
          try { await deleteDoc(doc(db, "anonimMesajlar", d.id)); div.remove(); } catch {}
        });
        $("inboxItems")?.appendChild(div);
      });
    } catch {
      if ($("inboxItems")) $("inboxItems").innerHTML = `<p class="empty-msg">Gelen kutusu şu an yüklenemedi.</p>`;
    }
  }
}

async function openPublicProfile(nickname) {
  const key = nickname.toLowerCase();
  activePublicProfile = { nickname, bio: "", avatar: "", anonOpen: true };
  try {
    const snap = await getDoc(doc(db, "okurlar", key));
    if (snap.exists()) activePublicProfile = { ...activePublicProfile, ...snap.data() };
  } catch {}

  if ($("pubProfileTitle")) $("pubProfileTitle").textContent = `@${activePublicProfile.nickname}`;
  if ($("pubName")) $("pubName").textContent = activePublicProfile.nickname;
  if ($("pubBio")) $("pubBio").textContent = activePublicProfile.bio || "Satır Arası okuru";
  if ($("pubAvatar")) {
    $("pubAvatar").innerHTML = activePublicProfile.avatar
      ? `<img src="${activePublicProfile.avatar}" alt="">`
      : `<span>${activePublicProfile.nickname.slice(0, 1).toUpperCase()}</span>`;
  }

  const theirQuotes = allQuotes.filter(q => q.ekleyen && q.ekleyen.toLowerCase() === key);
  const totalLikes = theirQuotes.reduce((s, q) => s + (q.begeni || 0), 0);
  renderBadgesGrid($("pubBadgesGrid"), theirQuotes.length, totalLikes, 0);

  if ($("pubAnonBox")) $("pubAnonBox").style.display = activePublicProfile.anonOpen === false ? "none" : "block";
  const listEl = $("pubQuotesList");
  if (listEl) {
    listEl.innerHTML = theirQuotes.length ? "" : `<p class="empty-msg">Henüz paylaştığı bir satır yok.</p>`;
    theirQuotes.forEach(q => listEl.appendChild(createQuoteListItem(q, "publicProfileModalOverlay")));
  }

  openModal("publicProfileModalOverlay");
}

$("sendAnonForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activePublicProfile || !$("anonMsgInput")) return;
  const lastSent = ls.get("sa_last_anon", 0);
  if (Date.now() - lastSent < 30000) { alert("Spam koruması: Yeni bir not bırakmak için 30 saniye bekle."); return; }
  const metin = $("anonMsgInput").value.trim();
  if (!metin) return;
  if (containsProfanity(metin)) { alert("Lütfen saygılı ve temiz bir dil kullan."); return; }
  try {
    await addDoc(collection(db, "anonimMesajlar"), {
      hedef: activePublicProfile.nickname.toLowerCase(), metin, tarih: serverTimestamp()
    });
    ls.set("sa_last_anon", Date.now());
    $("anonMsgInput").value = "";
    alert("Anonim satırın gizlice iletildi!");
  } catch {
    alert("Gönderilemedi, lütfen tekrar dene.");
  }
});

// ======================================================
// 8. GELİŞMİŞ ARAMA (ALINTILAR + OKURLAR)
// ======================================================
function createQuoteListItem(q, modalToClose) {
  const div = document.createElement("div");
  div.className = "list-item";
  div.innerHTML = `<div class="list-item-text">“${q.metin}”</div><div class="list-item-meta"><span>${q.kaynak || "Anonim"}</span><span>${q.kategori}</span></div>`;
  div.addEventListener("click", () => { renderQuote(q, true); closeModal(modalToClose); });
  return div;
}

$("archiveBtn")?.addEventListener("click", () => {
  if ($("archiveSearchInput")) $("archiveSearchInput").value = "";
  renderSearchResults();
  openModal("archiveModalOverlay");
});
$("searchTabQuotes")?.addEventListener("click", () => {
  activeSearchTab = "quotes";
  $("searchTabQuotes")?.classList.add("active");
  $("searchTabReaders")?.classList.remove("active");
  renderSearchResults();
});
$("searchTabReaders")?.addEventListener("click", () => {
  activeSearchTab = "readers";
  $("searchTabReaders")?.classList.add("active");
  $("searchTabQuotes")?.classList.remove("active");
  renderSearchResults();
});
$("archiveSearchInput")?.addEventListener("input", renderSearchResults);

async function renderSearchResults() {
  const term = $("archiveSearchInput")?.value.trim().toLowerCase() || "";
  const list = $("archiveList");
  if (!list) return;

  if (activeSearchTab === "quotes") {
    const matches = allQuotes.filter(q =>
      !term ||
      (q.metin || "").toLowerCase().includes(term) ||
      (q.kaynak || "").toLowerCase().includes(term) ||
      (q.kategori || "").toLowerCase().includes(term)
    );
    list.innerHTML = matches.length ? "" : `<p class="empty-msg">Eşleşen satır bulunamadı.</p>`;
    matches.slice(0, 40).forEach(q => list.appendChild(createQuoteListItem(q, "archiveModalOverlay")));
    return;
  }

  list.innerHTML = `<p class="empty-msg">Okurlar aranıyor...</p>`;
  try {
    const snap = await getDocs(query(collection(db, "okurlar"), limit(40)));
    const readers = [];
    snap.forEach(d => readers.push({ id: d.id, ...d.data() }));
    const filtered = readers.filter(r =>
      !term ||
      (r.nickname || "").toLowerCase().includes(term) ||
      (r.bio || "").toLowerCase().includes(term)
    );
    list.innerHTML = filtered.length ? "" : `<p class="empty-msg">Eşleşen okur bulunamadı.</p>`;
    filtered.forEach(r => {
      const div = document.createElement("div");
      div.className = "reader-row";
      const initial = (r.nickname || "?").slice(0, 1).toUpperCase();
      div.innerHTML = `
        <div class="avatar-circle">${r.avatar ? `<img src="${r.avatar}" alt="">` : `<span>${initial}</span>`}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:0.9rem;">@${r.nickname || r.id}</div>
          <div style="font-size:0.78rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.bio || "Satır Arası okuru"}</div>
        </div>`;
      div.addEventListener("click", () => {
        closeModal("archiveModalOverlay");
        openPublicProfile(r.nickname || r.id);
      });
      list.appendChild(div);
    });
  } catch {
    list.innerHTML = `<p class="empty-msg">Okur listesi şu an yüklenemedi.</p>`;
  }
}

// ======================================================
// 9. GÜNÜN DÜELLOSU, POPÜLER & KOLEKSİYONLAR
// ======================================================
let currentDuelPair = [];
let duelVotes = ls.get("sa_duel_votes", {});

function pickDuelPair() {
  if (allQuotes.length < 2) return [allQuotes[0], allQuotes[0]].filter(Boolean);
  const pool = [...allQuotes];
  const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const b = pool[Math.floor(Math.random() * pool.length)];
  return [a, b];
}

function renderDuel() {
  const container = $("duelContainer");
  if (!container) return;
  currentDuelPair = pickDuelPair();
  const key = currentDuelPair.map(q => q.id).sort().join("_");
  const votes = duelVotes[key] || { a: 0, b: 0, picked: "" };
  const total = (votes.a || 0) + (votes.b || 0);

  container.innerHTML = "";
  currentDuelPair.forEach((q, idx) => {
    const side = idx === 0 ? "a" : "b";
    const pct = total > 0 ? Math.round(((votes[side] || 0) / total) * 100) : 50;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `duel-option ${votes.picked ? "duel-voted" : ""} ${votes.picked === side ? "voted" : ""}`;
    btn.innerHTML = `
      <div class="list-item-text">“${q.metin}”</div>
      <div class="list-item-meta"><span>${q.kaynak || "Anonim"}</span><span>${q.kategori}</span></div>
      <div class="duel-bar-bg"><div class="duel-bar-fill" style="width:${pct}%"></div></div>
      <div class="duel-pct">%${pct} oy</div>`;
    btn.addEventListener("click", async () => {
      votes[side] = (votes[side] || 0) + 1;
      votes.picked = side;
      duelVotes[key] = votes;
      ls.set("sa_duel_votes", duelVotes);
      try { await setDoc(doc(db, "duellolar", key), { a: votes.a, b: votes.b, guncelleme: serverTimestamp() }, { merge: true }); } catch {}
      renderDuel();
    });
    container.appendChild(btn);
  });

  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.className = "btn-secondary";
  refreshBtn.style.width = "100%";
  refreshBtn.style.justifyContent = "center";
  refreshBtn.style.marginTop = "6px";
  refreshBtn.textContent = "Yeni Düello Çifti";
  refreshBtn.addEventListener("click", renderDuel);
  container.appendChild(refreshBtn);
}

$("duelBtn")?.addEventListener("click", () => { renderDuel(); openModal("duelModalOverlay"); });

$("popularBtn")?.addEventListener("click", () => {
  const list = $("popList");
  if (!list) return;
  const sorted = [...allQuotes].sort((a, b) => (b.begeni || 0) - (a.begeni || 0)).slice(0, 20);
  list.innerHTML = "";
  sorted.forEach(q => {
    const div = createQuoteListItem(q, "popModalOverlay");
    const meta = div.querySelector(".list-item-meta");
    if (meta) meta.innerHTML = `<span>${q.kaynak || "Anonim"}</span><span>♥ ${q.begeni || 0}</span>`;
    list.appendChild(div);
  });
  openModal("popModalOverlay");
});

$("saveToColBtn")?.addEventListener("click", () => {
  if (!currentQuote) return;
  const list = $("colSelectList");
  if (!list) return;
  list.innerHTML = "";
  myCollections.forEach(col => {
    const exists = col.items.includes(currentQuote.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `col-chip ${exists ? "active" : ""}`;
    btn.textContent = `${exists ? "✓ " : ""}${col.name} (${col.items.length})`;
    btn.addEventListener("click", () => {
      if (exists) col.items = col.items.filter(id => id !== currentQuote.id);
      else col.items.push(currentQuote.id);
      ls.set("sa_cols", myCollections);
      $("saveToColBtn")?.click();
    });
    list.appendChild(btn);
  });
  openModal("collectionModalOverlay");
});

$("createColBtn")?.addEventListener("click", () => {
  const name = $("newColNameInput")?.value.trim();
  if (!name) return;
  myCollections.push({ id: `col-${Date.now()}`, name, items: currentQuote ? [currentQuote.id] : [] });
  ls.set("sa_cols", myCollections);
  $("newColNameInput").value = "";
  $("saveToColBtn")?.click();
});

// ======================================================
// 10. HAFTANIN SORUSU, RAPORLAR & WRAPPED
// ======================================================
let currentWeeklyQuestion = "Bu hafta seni en çok düşündüren cümle neydi?";

async function loadWeeklyQuestion() {
  const qEl = $("weeklyQuestionText");
  const listEl = $("weeklyAnswersList");
  if (qEl) qEl.textContent = currentWeeklyQuestion;
  if ($("adminWeeklyEdit")) $("adminWeeklyEdit").style.display = isAdmin ? "block" : "none";
  if ($("weeklyQuestionInput")) $("weeklyQuestionInput").value = currentWeeklyQuestion;

  try {
    const qSnap = await getDoc(doc(db, "ayarlar", "haftaninSorusu"));
    if (qSnap.exists() && qSnap.data().soru) {
      currentWeeklyQuestion = qSnap.data().soru;
      if (qEl) qEl.textContent = currentWeeklyQuestion;
      if ($("weeklyQuestionInput")) $("weeklyQuestionInput").value = currentWeeklyQuestion;
    }
  } catch {}

  if (!listEl) return;
  listEl.innerHTML = `<p class="empty-msg">Yanıtlar yükleniyor...</p>`;
  try {
    const snap = await getDocs(query(collection(db, "haftaninCevaplari"), orderBy("tarih", "desc"), limit(30)));
    if (snap.empty) { listEl.innerHTML = `<p class="empty-msg">İlk cevabı sen bırak.</p>`; return; }
    listEl.innerHTML = "";
    snap.forEach(d => {
      const a = d.data();
      const div = document.createElement("div");
      div.className = "comment-item";
      div.innerHTML = `<div class="comment-head"><strong>${a.yazar || "Anonim"}</strong></div><div class="comment-body"></div>`;
      div.querySelector(".comment-body").textContent = a.metin;
      listEl.appendChild(div);
    });
  } catch {
    listEl.innerHTML = `<p class="empty-msg">Yanıtlar şu an yüklenemedi.</p>`;
  }
}

$("weeklyBtn")?.addEventListener("click", () => { loadWeeklyQuestion(); openModal("weeklyModalOverlay"); });

$("saveWeeklyQBtn")?.addEventListener("click", async () => {
  if (!isAdmin) return;
  const val = $("weeklyQuestionInput")?.value.trim();
  if (!val) return;
  try {
    await setDoc(doc(db, "ayarlar", "haftaninSorusu"), { soru: val, guncelleme: serverTimestamp() }, { merge: true });
    currentWeeklyQuestion = val;
    if ($("weeklyQuestionText")) $("weeklyQuestionText").textContent = val;
    alert("Haftanın sorusu güncellendi.");
  } catch {
    alert("Güncellenemedi.");
  }
});

$("weeklyAnswerForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("weeklyAnswerInput");
  const metin = input?.value.trim();
  if (!metin) return;
  input.value = "";
  try {
    await addDoc(collection(db, "haftaninCevaplari"), {
      yazar: userProfile.nickname || currentUser?.displayName || "Anonim", metin, tarih: serverTimestamp()
    });
    loadWeeklyQuestion();
  } catch {
    alert("Cevap gönderilemedi.");
  }
});

$("reportCardBtn")?.addEventListener("click", async () => {
  if (!currentQuote) return;
  try {
    await addDoc(collection(db, "bildirimler"), {
      quoteId: currentQuote.id, metin: currentQuote.metin, kaynak: currentQuote.kaynak || "Anonim",
      bildiren: userProfile.nickname || currentUser?.email || "Anonim", tarih: serverTimestamp()
    });
    alert("Bildirimin alındı, teşekkürler.");
  } catch {
    alert("Bildirim gönderilemedi.");
  }
});

async function loadReportsCount() {
  if (!isAdmin || !els.reportsBtn) return;
  try {
    const snap = await getDocs(collection(db, "bildirimler"));
    els.reportsBtn.style.display = snap.size > 0 ? "inline-flex" : "none";
    if (els.reportsCount) els.reportsCount.textContent = String(snap.size);
  } catch {}
}

$("reportsBtn")?.addEventListener("click", async () => {
  const list = $("reportsList");
  if (!list) return;
  list.innerHTML = `<p class="empty-msg">Bildirimler yükleniyor...</p>`;
  openModal("reportsModalOverlay");
  try {
    const snap = await getDocs(collection(db, "bildirimler"));
    list.innerHTML = snap.empty ? `<p class="empty-msg">Bekleyen bildirim yok.</p>` : "";
    snap.forEach(d => {
      const r = d.data();
      const div = document.createElement("div");
      div.className = "list-item";
      div.innerHTML = `
        <div class="list-item-text">“${r.metin || ""}”</div>
        <div class="list-item-meta"><span>${r.bildiren || "Anonim"}</span><button type="button" class="text-link-btn del-rep">Kapat</button></div>`;
      div.querySelector(".del-rep")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        await deleteDoc(doc(db, "bildirimler", d.id));
        div.remove();
        loadReportsCount();
      });
      list.appendChild(div);
    });
  } catch {
    list.innerHTML = `<p class="empty-msg">Bildirimler yüklenemedi.</p>`;
  }
});

function checkWrappedBanner() {
  const isDec13 = new Date().toISOString().slice(5, 10) === "12-13";
  $("wrappedBanner")?.classList.toggle("show", isDec13 || (stats.readCount || 0) >= 10);
}

$("openWrappedBtn")?.addEventListener("click", () => {
  const topCat = Object.entries(stats.catCounts || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || "Kitap";
  $("wrappedContent").innerHTML = `
    <div style="font-family:'Lora',serif;font-size:1.15rem;margin-bottom:6px;">Satır Arası Okuma Özetin</div>
    <div style="font-size:0.84rem;color:var(--text-muted);">Bu yıl satırların arasında iz bıraktın.</div>
    <div class="wrapped-stat-grid">
      <div class="wrapped-stat"><span>Okunan Kart</span><strong>${stats.readCount || 0}</strong></div>
      <div class="wrapped-stat"><span>Favori Satır</span><strong>${favIds.length}</strong></div>
      <div class="wrapped-stat"><span>En Sevilen Tür</span><strong>${topCat}</strong></div>
      <div class="wrapped-stat"><span>Okuma Serisi</span><strong>${stats.streak || 1} gün</strong></div>
    </div>`;
  openModal("wrappedModalOverlay");
});

// ======================================================
// 11. ALINTI EKLEME / DÜZENLEME, PAYLAŞ, KOPYALA & İTHAF
// ======================================================
$("openModalBtn")?.addEventListener("click", () => {
  $("editId").value = "";
  $("formModalTitle").textContent = "Yeni Satır Ekle";
  $("submitBtn").textContent = "Ekle";
  $("quoteForm")?.reset();
  openModal("addModalOverlay");
});

$("quoteForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const metin = $("inputText")?.value.trim();
  if (!metin) return;
  const kategori = $("inputCategory")?.value || "Kitap";
  const kaynak = $("inputAuthor")?.value.trim() || userProfile.nickname || "Anonim";
  const sarkiUrl = $("inputSongUrl")?.value.trim() || "";
  const ekleyen = userProfile.nickname || currentUser?.displayName || "";
  const editId = $("editId")?.value;

  const payload = { metin, kategori, kaynak, sarkiUrl, ekleyen };
  try {
    if (editId && !editId.startsWith("def-")) {
      await updateDoc(doc(db, "alintilar", editId), payload);
      const target = allQuotes.find(q => q.id === editId);
      if (target) Object.assign(target, payload);
    } else {
      const ref = await addDoc(collection(db, "alintilar"), { ...payload, begeni: 0, yorumSayisi: 0, tarih: serverTimestamp() });
      allQuotes.unshift({ id: ref.id, ...payload, begeni: 0, yorumSayisi: 0 });
    }
    filteredQuotes = activeCategory === "Tümü" ? [...allQuotes] : allQuotes.filter(q => q.kategori === activeCategory);
    closeModal("addModalOverlay");
    renderQuote(allQuotes[0], true);
  } catch {
    alert("Satır kaydedilemedi.");
  }
});

$("adminEditBtn")?.addEventListener("click", () => {
  if (!currentQuote || !isAdmin) return;
  $("editId").value = currentQuote.id;
  $("formModalTitle").textContent = "Satırı Düzenle";
  $("submitBtn").textContent = "Kaydet";
  $("inputCategory").value = currentQuote.kategori || "Kitap";
  $("inputText").value = currentQuote.metin || "";
  $("inputAuthor").value = currentQuote.kaynak || "";
  $("inputSongUrl").value = currentQuote.sarkiUrl || "";
  openModal("addModalOverlay");
});

$("adminDeleteBtn")?.addEventListener("click", async () => {
  if (!currentQuote || !isAdmin) return;
  if (!confirm("Bu satırı silmek istediğine emin misin?")) return;
  try {
    if (!currentQuote.id.startsWith("def-")) await deleteDoc(doc(db, "alintilar", currentQuote.id));
    allQuotes = allQuotes.filter(q => q.id !== currentQuote.id);
    filteredQuotes = filteredQuotes.filter(q => q.id !== currentQuote.id);
    showRandomQuote();
  } catch {
    alert("Silinemedi.");
  }
});

$("adminFeaturedBtn")?.addEventListener("click", async () => {
  if (!currentQuote || !isAdmin) return;
  const nextVal = !currentQuote.kurucuSecimi;
  currentQuote.kurucuSecimi = nextVal;
  els.adminFeaturedBtn?.classList.toggle("active", nextVal);
  els.featuredBadge?.classList.toggle("show", nextVal);
  try {
    if (!currentQuote.id.startsWith("def-")) {
      await updateDoc(doc(db, "alintilar", currentQuote.id), { kurucuSecimi: nextVal });
    }
  } catch {}
});

$("copyBtn")?.addEventListener("click", () => {
  if (!currentQuote) return;
  navigator.clipboard?.writeText(`“${currentQuote.metin}” — ${currentQuote.kaynak || "Anonim"}`);
  alert("Satır kopyalandı.");
});

els.shareBtn?.addEventListener("click", async () => {
  if (!currentQuote) return;
  const text = `“${currentQuote.metin}” — ${currentQuote.kaynak || "Anonim"}\n${location.href}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Satır Arası", text }); return; } catch {}
  }
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  try { await navigator.clipboard?.writeText(text); } catch {}
  window.open(waUrl, "_blank", "noopener,noreferrer");
});

let selectedGiftAnim = "envelope";
let selectedGiftTheme = "light";

document.querySelectorAll("[data-gift-anim]").forEach(btn => {
  btn.addEventListener("click", () => {
    selectedGiftAnim = btn.dataset.giftAnim;
    document.querySelectorAll("[data-gift-anim]").forEach(b => b.classList.toggle("active", b.dataset.giftAnim === selectedGiftAnim));
  });
});

document.querySelectorAll("[data-gift-theme]").forEach(btn => {
  btn.addEventListener("click", () => {
    selectedGiftTheme = btn.dataset.giftTheme;
    document.querySelectorAll("[data-gift-theme]").forEach(b => b.classList.toggle("active", b.dataset.giftTheme === selectedGiftTheme));
  });
});

els.giftBtn?.addEventListener("click", () => {
  if (!currentQuote) return;
  $("giftFromInput").value = userProfile.nickname || "";
  $("giftNoteInput").value = "";
  openModal("giftModalOverlay");
});

$("copyGiftLinkBtn")?.addEventListener("click", () => {
  if (!currentQuote) return;
  const params = new URLSearchParams({
    ithaf: String(currentQuote.id),
    anim: selectedGiftAnim,
    tema: selectedGiftTheme
  });
  const from = $("giftFromInput")?.value.trim();
  const note = $("giftNoteInput")?.value.trim();
  if (from) params.set("kimden", from);
  if (note) params.set("not", note);
  const url = `${location.origin}${location.pathname}?${params.toString()}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  stats.giftCount = (stats.giftCount || 0) + 1;
  ls.set("sa_stats", stats);
  closeModal("giftModalOverlay");
  alert("İthaf linki kopyalandı!");
});

$("openEnvelopeBtn")?.addEventListener("click", () => {
  const overlay = $("envelopeModalOverlay");
  if (!overlay) return;
  overlay.classList.add("opening");
  setTimeout(() => {
    overlay.classList.remove("opening");
    closeModal("envelopeModalOverlay");
  }, 1150);
});

// ======================================================
// 12. REHBER, BAŞLANGIÇ & FIREBASE YÜKLEME
// ======================================================
$("guideBtn")?.addEventListener("click", () => openModal("guideModalOverlay"));

async function loadFirestoreQuotes() {
  try {
    const snap = await getDocs(query(collection(db, "alintilar"), orderBy("tarih", "desc"), limit(120)));
    const remote = [];
    snap.forEach(d => remote.push({ id: d.id, ...d.data() }));
    if (remote.length) {
      allQuotes = [...remote, ...varsayilanAlintilar];
      filteredQuotes = [...allQuotes];
    }
  } catch {}
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  isAdmin = !!(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  els.adminBar?.classList.toggle("show", isAdmin);
  if (isAdmin) loadReportsCount();
  if ($("profileModalOverlay")?.classList.contains("open")) renderAuthArea();
});

async function init() {
  applyAppearance();
  updateSoundIcon();
  updateNavProfileUI();
  await loadFirestoreQuotes();

  const params = new URLSearchParams(location.search);
  const profilParam = params.get("profil");
  const ithafId = params.get("ithaf");

  if (ithafId) {
    const found = allQuotes.find(q => String(q.id) === String(ithafId)) || allQuotes[0];
    renderQuote(found, false);
    const anim = params.get("anim") || "envelope";
    const tema = params.get("tema") || "light";
    const kimden = params.get("kimden") || "";
    const not = params.get("not") || "";
    const envOverlay = $("envelopeModalOverlay");
    if (envOverlay) {
      envOverlay.dataset.giftAnim = anim;
      envOverlay.dataset.giftTheme = tema;
    }
    if ($("envelopeTitle")) $("envelopeTitle").textContent = kimden ? `${kimden} sana bir satır bıraktı` : "Sana bir satır bırakıldı";
    if ($("envelopeNotePreview")) $("envelopeNotePreview").textContent = not ? `“${not}”` : `“${found.metin}”`;
    if (els.dedicationBanner) {
      els.dedicationBanner.textContent = kimden ? `✦ ${kimden} tarafından sana ithaf edildi` : "✦ Sana ithaf edilen bir satır";
      els.dedicationBanner.classList.add("show");
    }
    openModal("envelopeModalOverlay");
  } else {
    const daily = allQuotes.find(q => q.id === getDailyQuoteId()) || allQuotes[0];
    renderQuote(daily, false);
  }

  if (profilParam) {
    setTimeout(() => openPublicProfile(profilParam), 350);
  } else if (!ls.get("sa_guide_seen", false)) {
    ls.set("sa_guide_seen", true);
    setTimeout(() => openModal("guideModalOverlay"), 550);
  }
}

init();

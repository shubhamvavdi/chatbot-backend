const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const puppeteer = require("puppeteer");
const cors = require("cors");

/* ============================================================
   ✅ CONFIGURATION & SETUP
============================================================ */
const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

const PORT = process.env.PORT || 5000;

// Global State
let browser = null;
let listPage = null;
let activeMatchPage = null;
let activeMatchUrl = null;
let isScrapingList = false;
let isScrapingMatch = false;

// Cache
let cachedMatches = [];

/* ============================================================
   ✅ HELPER FUNCTIONS
============================================================ */
const delay = (ms) => new Promise((res) => setTimeout(res, ms));

/* ============================================================
   ✅ 1. BROWSER MANAGEMENT (Resilient)
============================================================ */
async function startBrowser() {
  if (browser) return browser;

  console.log("🚀 Launching Headless Browser...");
  try {
    browser = await puppeteer.launch({
      headless: "new", // Use new headless mode
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--disable-gpu",
        "--window-size=1920,1080",
      ],
    });

    browser.on("disconnected", () => {
      console.log("❌ Browser Crashed/Disconnected! Restarting...");
      browser = null;
      activeMatchPage = null;
      listPage = null;
      setTimeout(startBrowser, 5000);
    });

    console.log("✅ Browser Launched Successfully!");

    // Start the global list scraper immediately
    startListScraper();
  } catch (error) {
    console.error("❌ Failed to launch browser:", error);
    process.exit(1);
  }
}

/* ============================================================
   ✅ 2. GLOBAL MATCH LIST SCRAPER (All Matches: Live, Upcoming, Results)
============================================================ */
async function startListScraper() {
  if (isScrapingList) return;
  isScrapingList = true;

  try {
    if (!browser) await startBrowser();
    listPage = await browser.newPage();

    // Optimize Page - Block Media
    await listPage.setRequestInterception(true);
    listPage.on("request", (req) => {
      if (["image", "stylesheet", "font", "media"].includes(req.resourceType())) {
        req.abort();
      } else {
        req.continue();
      }
    });

    console.log("📡 Navigating to Main Page for All Matches...");
    await listPage.goto("https://crex.com/", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    scrapeListLoop();
  } catch (error) {
    console.error("⚠️ List Scraper Init Error:", error.message);
    isScrapingList = false;
    setTimeout(startListScraper, 5000);
  }
}

async function scrapeListLoop() {
  if (!browser || !listPage || listPage.isClosed()) {
    isScrapingList = false;
    return startListScraper();
  }

  try {
    const matches = await listPage.evaluate(() => {
      const allMatches = [];

      // Scrape Live Matches
      const liveCards = Array.from(document.querySelectorAll(".live-card"));
      liveCards.forEach((card) => {
        const href = card.querySelector("a")?.getAttribute("href");
        const teams = card.querySelectorAll(".team-score");
        allMatches.push({
          id: href ? href.split('/').pop() : Math.random().toString(36).substr(2, 9),
          url: href ? "https://crex.com" + href : "",
          series: card.querySelector(".snameTag")?.innerText.trim() || "",
          matchInfo: card.querySelector(".match-number")?.innerText.trim() || "",
          status: "Live",
          type: "live",
          team1: {
            name: teams[0]?.querySelector(".team-name")?.innerText.trim() || "",
            score: teams[0]?.querySelector(".inning-active")?.innerText.trim() || "",
            img: teams[0]?.querySelector("img")?.src || ""
          },
          team2: {
            name: teams[1]?.querySelector(".team-name")?.innerText.trim() || "",
            score: teams[1]?.querySelector(".inning-active")?.innerText.trim() || "",
            img: teams[1]?.querySelector("img")?.src || ""
          },
        });
      });

      // Scrape Upcoming Matches
      const upcomingCards = Array.from(document.querySelectorAll(".upcoming-card"));
      upcomingCards.forEach((card) => {
        const href = card.querySelector("a")?.getAttribute("href");
        const teams = card.querySelectorAll(".team-score");
        allMatches.push({
          id: href ? href.split('/').pop() : Math.random().toString(36).substr(2, 9),
          url: href ? "https://crex.com" + href : "",
          series: card.querySelector(".snameTag")?.innerText.trim() || "",
          matchInfo: card.querySelector(".match-number")?.innerText.trim() || "",
          status: card.querySelector(".comment")?.innerText.trim() || "Upcoming",
          type: "upcoming",
          team1: {
            name: teams[0]?.querySelector(".team-name")?.innerText.trim() || "",
            score: "",
            img: teams[0]?.querySelector("img")?.src || ""
          },
          team2: {
            name: teams[1]?.querySelector(".team-name")?.innerText.trim() || "",
            score: "",
            img: teams[1]?.querySelector("img")?.src || ""
          },
        });
      });

      // Scrape Results (Completed Matches)
      const resultCards = Array.from(document.querySelectorAll(".result-card"));
      resultCards.forEach((card) => {
        const href = card.querySelector("a")?.getAttribute("href");
        const teams = card.querySelectorAll(".team-score");
        allMatches.push({
          id: href ? href.split('/').pop() : Math.random().toString(36).substr(2, 9),
          url: href ? "https://crex.com" + href : "",
          series: card.querySelector(".snameTag")?.innerText.trim() || "",
          matchInfo: card.querySelector(".match-number")?.innerText.trim() || "",
          status: card.querySelector(".comment")?.innerText.trim() || "Completed",
          type: "result",
          team1: {
            name: teams[0]?.querySelector(".team-name")?.innerText.trim() || "",
            score: teams[0]?.querySelector(".inning-active")?.innerText.trim() || "",
            img: teams[0]?.querySelector("img")?.src || ""
          },
          team2: {
            name: teams[1]?.querySelector(".team-name")?.innerText.trim() || "",
            score: teams[1]?.querySelector(".inning-active")?.innerText.trim() || "",
            img: teams[1]?.querySelector("img")?.src || ""
          },
        });
      });

      return allMatches;
    });

    cachedMatches = matches;
    io.emit("allMatches", matches);

    // Scrape every 5 seconds for all matches
    setTimeout(scrapeListLoop, 5000);
  } catch (error) {
    console.log("⚠️ List Loop Error (Retrying in 5s)...");
    setTimeout(scrapeListLoop, 5000);
  }
}

/* ============================================================
   ✅ 3. DEEP MATCH SCRAPER (Targeted)
============================================================ */

/**
 * Ensures we only run ONE scraper for a specific URL.
 * If multiple users want the same match, they share the stream.
 */
async function startMatchScraper(matchUrl) {
  // 1. If we are already scraping this exact URL, do nothing.
  if (activeMatchUrl === matchUrl && activeMatchPage && !activeMatchPage.isClosed()) {
    console.log("♻️  Already scraping this match. User joined existing stream.");
    return;
  }

  // 2. If scraping a different match, stop it first.
  if (activeMatchPage) {
    console.log("🛑 Stopping previous match scraper...");
    await activeMatchPage.close().catch(() => {});
    activeMatchPage = null;
    activeMatchUrl = null;
    isScrapingMatch = false;
  }

  // 3. Handle Series URL conversion (if needed)
  if (matchUrl.includes("/series/")) {
    const convertedUrl = cachedMatches.find(m => m.url.includes("/scoreboard/") && m.series === matchUrl.split('/').pop())?.url;
    if (convertedUrl) {
      matchUrl = convertedUrl;
      console.log("🔀 Series URL converted to:", matchUrl);
    } else {
      console.log("❌ Could not convert series URL. Proceeding with original.");
    }
  }

  console.log("🔥 Starting Deep Scraper for:", matchUrl);
  activeMatchUrl = matchUrl;
  isScrapingMatch = true;

  try {
    if (!browser) await startBrowser();
    activeMatchPage = await browser.newPage();

    // Optimize
    await activeMatchPage.setRequestInterception(true);
    activeMatchPage.on("request", (req) => {
      if (["image", "stylesheet", "font"].includes(req.resourceType())) req.abort();
      else req.continue();
    });

    await activeMatchPage.goto(matchUrl, { waitUntil: "domcontentloaded", timeout: 60000 });

    // Try to click "Scorecard" tab if it exists (for live/results)
    try {
      await activeMatchPage.waitForSelector('a[href*="scorecard"]', { timeout: 3000 });
      await activeMatchPage.evaluate(() => {
        const btn = document.querySelector('a[href*="scorecard"]');
        if (btn) btn.click();
      });
      await delay(2000);
    } catch (e) {
      console.log("⚠️ Scorecard tab not found or already active.");
    }

    scrapeDeepLoop();

  } catch (error) {
    console.error("❌ Deep Scraper Failed:", error);
    activeMatchUrl = null;
    isScrapingMatch = false;
  }
}

async function scrapeDeepLoop() {
  if (!activeMatchPage || activeMatchPage.isClosed() || !activeMatchUrl) {
    isScrapingMatch = false;
    return;
  }

  // Check if anyone is actually listening. If room empty, stop scraping to save RAM.
  const room = io.sockets.adapter.rooms.get(activeMatchUrl);
  if (!room || room.size === 0) {
    console.log("💤 No users in room. Pausing Deep Scraper.");
    await activeMatchPage.close().catch(() => {});
    activeMatchPage = null;
    activeMatchUrl = null;
    isScrapingMatch = false;
    return;
  }

  try {
    const data = await activeMatchPage.evaluate(() => {
      const getText = (sel) => document.querySelector(sel)?.innerText.trim() || "";

      // Batting
      const batting = Array.from(document.querySelectorAll(".scorecard-table tbody tr")).map(row => {
        const cols = row.querySelectorAll("td");
        if (cols.length < 6) return null;
        return {
          name: cols[0]?.innerText.trim(),
          runs: cols[1]?.innerText.trim(),
          balls: cols[2]?.innerText.trim(),
          fours: cols[3]?.innerText.trim(),
          sixes: cols[4]?.innerText.trim(),
          sr: cols[5]?.innerText.trim()
        };
      }).filter(Boolean);

      // Bowling
      const bowling = Array.from(document.querySelectorAll(".bowling-table tbody tr")).map(row => {
        const cols = row.querySelectorAll("td");
        if (cols.length < 5) return null;
        return {
          name: cols[0]?.innerText.trim(),
          overs: cols[1]?.innerText.trim(),
          runs: cols[2]?.innerText.trim(),
          wickets: cols[3]?.innerText.trim(),
          economy: cols[4]?.innerText.trim()
        };
      }).filter(Boolean);

      // Extract score summary
      const totalScore = document.querySelector('.score')?.innerText.trim() || "";
      const overs = document.querySelector('.overs')?.innerText.trim() || "";
      const target = document.querySelector('.target')?.innerText.trim() || "";
      const requiredRunRate = document.querySelector('.rrr')?.innerText.trim() || "";
      const extras = document.querySelector('.extras')?.innerText.trim() || "";

      // Recent balls
      const recentBalls = Array.from(document.querySelectorAll(".ball-circle")).map(e => e.innerText.trim()).slice(-8);

      // Fall of wickets
      const fallOfWickets = Array.from(document.querySelectorAll(".fall-of-wicket")).map(e => e.innerText.trim());

      return {
        totalScore,
        overs,
        target,
        requiredRunRate,
        extras,
        recentBalls,
        batting,
        bowling,
        fallOfWickets
      };
    });

    io.to(activeMatchUrl).emit("deepDataUpdate", data);

    // Loop faster for live updates
    setTimeout(scrapeDeepLoop, 1500);

  } catch (error) {
    console.log("⚠️ Deep Loop Glitch (Retrying)...", error.message);
    if (error.message.includes("detached") || error.message.includes("Target closed")) {
      try {
        await activeMatchPage.reload({ waitUntil: 'domcontentloaded' });
      } catch(e) {
        console.log("❌ Failed to reload page.");
      }
    }
    setTimeout(scrapeDeepLoop, 3000);
  }
}

/* ============================================================
   ✅ 4. SOCKET HANDLING
============================================================ */
io.on("connection", (socket) => {
  console.log(`👤 User Connected: ${socket.id}`);

  // Send current list immediately
  socket.emit("allMatches", cachedMatches);

  socket.on("joinMatch", (matchUrl) => {
    // Leave previous rooms
    socket.rooms.forEach(room => {
      if (room !== socket.id) socket.leave(room);
    });

    console.log(`👉 User ${socket.id} joining: ${matchUrl}`);
    socket.join(matchUrl);

    // Start scraping logic
    startMatchScraper(matchUrl);
  });

  socket.on("disconnect", () => {
    console.log(`👋 User Disconnected: ${socket.id}`);
  });
});

/* ============================================================
   ✅ 5. START SERVER
============================================================ */
app.get("/", (req, res) => res.send("✅ Crex Scraper Backend Running"));

server.listen(PORT, () => {
  console.log(`✅ Server Running on http://localhost:${PORT}`);
  startBrowser();
});
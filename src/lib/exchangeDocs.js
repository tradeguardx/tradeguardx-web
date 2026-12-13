/**
 * The help centre at /help — the seven articles that describe the ENGINE, not
 * any one exchange.
 *
 * This file used to hold a per-venue setup guide as well, keyed by broker, and
 * DocsPage picked between them with React state. That meant one URL
 * (/help/getting-started) for three different articles: Delta's was the only
 * one a crawler ever saw, CoinDCX's had no address at all, and Shark — live and
 * connectable — was not in the list, so it was unreachable even by clicking.
 *
 * The setup guides now live in venueGuides.js under /exchanges/<venue>/api-key,
 * one URL each. What is left here is what was always genuinely shared: the kill
 * switch behaves identically wherever your key points, so it is described once.
 * With nothing venue-specific left, the broker toggle went too — it offered a
 * choice that no longer changed anything on the page.
 *
 * Article shape: { slug, title, intro, sections: Section[] }
 * Section shape: { heading?, body?, list?: [{ bold?, text }], steps?: [{ title, body?, sub?: string[], note? }], note? }
 */

export const HELP_ARTICLES = [
  {
    slug: 'how-it-works',
    navTitle: 'How enforcement works',
    title: 'How TradeGuardX watches your account',
    intro:
      'Once your key is connected, a dedicated engine keeps a live connection to your exchange and streams your positions, orders, and balances — and checks every update against your rules within seconds.',
    sections: [
      {
        body: 'It also subscribes to the public mark-price feed, so your unrealized P&L stays accurate even while you\'re idle.',
        list: [
          { bold: 'Real-time:', text: 'positions and P&L are tracked as they change, not polled occasionally.' },
          { bold: 'Idle-safe:', text: 'the mark-price feed means a position bleeding out while you\'re away can still trip your daily-loss limit.' },
          { bold: 'Server-side:', text: 'enforcement runs in the cloud, so it works whether or not your browser is open.' },
        ],
      },
    ],
  },
  {
    slug: 'kill-switch',
    navTitle: 'The kill switch',
    // The setup video, rules to live firing (tutorials.js lesson key).
    video: 'set-up-rules',
    title: 'What happens when you break a trading rule',
    intro:
      'There is one kill switch and two ways to fire it: a rule breach fires it for you, or you fire it yourself. What it does is identical either way — only the trigger and the lock length differ.',
    sections: [
      {
        heading: 'What it does, every time',
        body: 'Three steps, in this order. It runs a verify-and-retry sequence so it does not give up if the exchange is briefly slow.',
        list: [
          { bold: '1. Cancel:', text: 'every open order on the account is cancelled.' },
          { bold: '2. Close:', text: 'every open position is market-closed — then verified, and retried if the exchange says otherwise.' },
          { bold: '3. Lock:', text: 'the account enters a cooldown. Anything you open during that window is force-closed on sight and does not count as a trade.' },
        ],
        note: 'The lock is written to the database before any closing happens, so a crash mid-close cannot leave you unlocked. It survives an engine restart and can only be lifted by the clock — never by an error.',
      },
      {
        heading: 'Rule-based — the engine fires it',
        body: 'You set the limit once; the engine watches and acts. Four rules fire the full kill switch:',
        list: [
          { bold: 'Daily Loss Protection:', text: 'your trading loss for the day hits the limit. Locks until your next daily reset.' },
          { bold: 'Max Trades Per Day:', text: 'you hit your trade count. Locks until your next daily reset.' },
          { bold: 'Daily Profit Target:', text: 'you BOOK your target and are flat. Locks until your next daily reset — the win stays a win.' },
          { bold: 'Close After N Losses:', text: 'a losing streak. Two tiers, each firing once per streak: a soft lock at your chosen count (default 3 losses → 3h) and a hard lock if it continues (default 5 losses → 12h). A hard lock resets the session when it lifts; a win resets the streak before either.' },
        ],
        note: 'Deposits are ignored by Daily Loss Protection — it measures trading result, not the balance moving.',
      },
      {
        heading: 'Rules that do NOT fire the kill switch',
        body: 'Worth knowing precisely, so you are not relying on something that was never going to close a position:',
        list: [
          { bold: 'Risk Per Trade:', text: 'closes the ONE position whose stop implies more risk than your limit. It does not cancel your other orders and does not lock the account.' },
          { bold: 'Stop Loss Protection:', text: 'alert only. It tells you a position is sitting open without a stop attached; it never closes it. Force-closing you for not having set a stop yet would be worse than the problem.' },
          { bold: 'Max Drawdown Lock:', text: 'alert only today, despite the name. It notifies when your account is down past your threshold from its starting balance; it does not close or lock. Do not rely on it as a floor.' },
        ],
      },
      {
        heading: 'Manual — you fire it yourself',
        body: 'On Live guard, "Arm the lockout" closes the account to you for a window you pick: 3, 6 or 12 hours, or a break of 1, 3 or 7 days. Use it when you can feel the tilt coming and would rather not test your own discipline. The red Kill switch button in the top bar opens the same dialog from any screen.',
        list: [
          { bold: 'With a trade open, you choose:', text: 'keep the trade, with its stop loss and target, while every new trade is closed, or close everything and lock now.' },
          { bold: 'There is no cancel:', text: 'once armed you cannot call it off. Only the clock lifts it. Support can lift it if something real has happened.' },
          { bold: 'You can extend, never shorten:', text: 'arming again for longer pushes the release out. Arming for less keeps the lock you already have — otherwise re-arming for one hour would be an off button.' },
          { bold: 'It asks twice:', text: 'a confirm step spells out the window before it arms, because you cannot undo it afterwards.' },
          { bold: 'It will refuse to arm:', text: 'if nothing could enforce it — no key, or a key that cannot trade. A lockout you can walk around is not a commitment, so we would rather not offer it.' },
        ],
        note: 'Once armed, the watchdog closes anything you open for the rest of the window, wherever you placed it.',
      },
    ],
  },
  {
    slug: 'cooldowns',
    navTitle: 'Cooldowns & locks',
    title: 'How long does a trading cooldown last?',
    intro:
      'Every lock is time-based and self-releasing. Nothing you do on the exchange shortens one, and no error can leave you locked forever.',
    sections: [
      {
        heading: 'How long each one runs',
        list: [
          { bold: 'Daily loss / profit target / max trades:', text: 'until your next daily reset, early morning your time (05:00; 05:30 in India).' },
          { bold: 'Loss streak, soft tier:', text: 'a fixed window from when it fired — 3 hours by default.' },
          { bold: 'Loss streak, hard tier:', text: 'a longer fixed window — 12 hours by default. When it lifts, your session resets.' },
          { bold: 'Manual lockout:', text: 'exactly the window you picked: 3, 6 or 12 hours, or a break of 1, 3 or 7 days.' },
        ],
        note: 'A losing-streak lock can never be set longer than 24 hours, so no rule setting can lock you out indefinitely. The longest lock is a 7-day break, and only you can start one.',
      },
      {
        heading: 'While a lock is running',
        list: [
          { bold: 'New trades are closed on sight:', text: 'a watchdog flattens anything that appears, wherever you placed it — web, mobile app or a third-party client.' },
          { bold: 'Blocked trades are free:', text: 'they do not count toward your daily trade limit and do not extend your losing streak.' },
          { bold: 'Your key is frozen:', text: 'you cannot disconnect or replace your API key during a lock. Otherwise pulling the key would be the way around it.' },
          { bold: 'Rules that are ON are frozen too:', text: 'you cannot loosen or disable them mid-lock. Rules that are off can still be turned on.' },
        ],
      },
      {
        heading: 'Where to watch it',
        body: 'Live guard shows the countdown to release, and the header carries a "Locked" pill from any page so you can see it without going looking. The activity feed names the rule that fired and the trades it closed.',
      },
    ],
  },
  {
    "slug": "rules",
    "navTitle": "Your rules",
    "title": "Which trading rules can be automated?",
    "intro": "TradeGuardX has seven rules. You switch on the ones you want for each account on the Rules page, set your numbers once, and the engine checks every fill against them. Four of them close your trades and lock the account. One closes a single trade. Two only alert you.",
    "sections": [
      {
        "heading": "Rules that close everything and lock the account",
        "body": "These four fire the kill switch: open orders are cancelled, open positions are closed, and the account is locked. Anything you open during the lock is closed straight away.",
        "list": [
          {
            "bold": "Daily Loss Protection:",
            "text": "you set the most you are willing to lose in a day, and a warning level before it. When today's trading loss reaches the limit, everything is closed and the account stays locked until your next daily reset. Open trades count as well as closed ones, and deposits are ignored."
          },
          {
            "bold": "Max Trades Per Day:",
            "text": "you set how many trades you allow yourself. Once you reach the count, the account locks until your next daily reset. Trades that are closed during a lock do not count against you."
          },
          {
            "bold": "Close After N Losses:",
            "text": "a break after a run of losing trades. It has two levels: a short lock after a few losses in a row (3 losses and 3 hours unless you change them) and a longer one if the run continues (5 losses and 12 hours). A winning trade resets the count. The number of losses has to be lower than your max trades per day."
          },
          {
            "bold": "Daily Profit Target:",
            "text": "locks the day once you have made what you set out to make, so a good day stays a good day. You choose what happens at the target; the three choices are below."
          }
        ]
      },
      {
        "heading": "Daily Profit Target: three ways to end a winning day",
        "list": [
          {
            "bold": "Lock once you are flat:",
            "text": "the default. When your profit reaches the target, the day locks as soon as you have no open trade. We never close a winning trade for you."
          },
          {
            "bold": "Close and lock at the target:",
            "text": "the moment today's profit, booked plus open, touches the target, we close your open trades and lock the day."
          },
          {
            "bold": "Trail, then close and lock:",
            "text": "at the target we protect part of the profit and raise that level as profit grows. If profit falls back to it, we close your open trades and lock the day."
          }
        ]
      },
      {
        "heading": "The rule that closes one trade",
        "list": [
          {
            "bold": "Risk Per Trade:",
            "text": "you set the most you will risk on a single trade as a share of your account. If a position's stop loss puts more than that at risk, that one position is closed. Your other trades and orders are left alone and the account is not locked."
          }
        ]
      },
      {
        "heading": "Rules that only alert you",
        "body": "These two never close a trade and never lock the account. Do not rely on them to stop a loss.",
        "list": [
          {
            "bold": "Stop Loss Protection:",
            "text": "tells you when a new position has been open for a short while without a stop loss attached. You choose how long it waits."
          },
          {
            "bold": "Max Drawdown Lock:",
            "text": "tells you when the account has fallen past your chosen percentage. Despite the name, today it is alert only."
          }
        ]
      },
      {
        "heading": "What a rule needs before it can act",
        "list": [
          {
            "bold": "A key that can trade:",
            "text": "with a read-only key every rule shows \"Alerts only\". We can see the breach and tell you, but we cannot close anything."
          },
          {
            "bold": "A working connection:",
            "text": "if the key is removed or rejected, rules show \"Not working yet\" until you reconnect."
          },
          {
            "bold": "An active plan:",
            "text": "without one, rules are saved but not enforced."
          }
        ],
        "note": "The Rules page says which of these you are in at the top: Protected, Alerts only, Not working or No rules on."
      },
      {
        "heading": "Changing a rule later",
        "body": "Rules are meant to be set while you are calm and left alone. Once rule lock is on, a rule that is switched on cannot be loosened, tightened or switched off until the lock ends. Switching on a new rule is always allowed. The Rule lock article explains the options."
      }
    ]
  },
  {
    slug: 'changing-rules',
    navTitle: 'Rule lock',
    // Rewritten 24 Nov 2026 to match the rule lock video: the 24-hour
    // cooling-off this page described is retired.
    video: 'rule-lock',
    title: "Rule lock: why you can't change rules mid-day",
    intro:
      "You set your rules while you are calm. Rule lock makes sure the angry version of you can't undo them: once the lock is on, your rules stay exactly as you set them until it ends.",
    sections: [
      {
        heading: 'How rule lock works',
        list: [
          { bold: 'Choose how long:', text: 'Off, 3 days, 7 days (the default) or 30 days.' },
          { bold: 'A 15-minute setup window:', text: 'after you save, you can change anything for 15 minutes, including the lock itself. Then your rules freeze.' },
          { bold: 'Tightening is frozen too:', text: 'a locked rule cannot be changed in either direction, so the lock means exactly what you set.' },
          { bold: 'With the lock Off:', text: 'rules can be edited only in the morning, before your first trade of the day. No edits during your trading day.' },
          { bold: 'Never locked:', text: 'switching a rule on is always allowed.' },
          { bold: 'Need a change mid-lock?', text: 'Raise a support ticket.' },
        ],
      },
      {
        heading: 'Your API key during a lock',
        body: "While a kill-switch lock is running you can't disconnect or replace your API key in TradeGuardX. That keeps the kill switch alive when it matters most. You can still revoke the key on your exchange at any time; we then can't close anything, and we tell you it stopped working.",
      },
    ],
  },
  {
    "slug": "live-dashboard",
    "navTitle": "Live guard",
    "title": "Watching a trading session in real time",
    "intro": "Live guard is the screen to keep open while you trade. It shows where today stands against your limits, what is open right now, and what each rule is doing, and it updates as your trades fill.",
    "sections": [
      {
        "heading": "The status line",
        "body": "A strip at the top says in a word or two what the guard is doing right now.",
        "list": [
          {
            "bold": "Guard live:",
            "text": "your rules are armed and we can close positions from our servers."
          },
          {
            "bold": "Getting close:",
            "text": "you have used half of today's loss budget, or you have one trade left."
          },
          {
            "bold": "Near the limit:",
            "text": "you have used 80% or more of the loss budget, or reached your trade cap."
          },
          {
            "bold": "Locked out:",
            "text": "a rule or your own lockout has closed the day. New trades on this account are closed."
          },
          {
            "bold": "Watching:",
            "text": "your key is read-only, so we can alert you but cannot close anything."
          },
          {
            "bold": "Not watching:",
            "text": "no key is connected, so nothing on this account is being watched."
          },
          {
            "bold": "Delayed or Reconnecting:",
            "text": "no update has arrived for a while with a position open. The figures shown are the last ones we received."
          }
        ]
      },
      {
        "heading": "Today's numbers",
        "body": "The main card shows today's profit or loss for the session with a one-line summary, for example how far into the loss budget you are. Four tiles sit beside it:",
        "list": [
          {
            "bold": "Loss budget left:",
            "text": "how much more you can lose before the day is closed."
          },
          {
            "bold": "Trades today:",
            "text": "trades taken against your cap, with a dot for each one."
          },
          {
            "bold": "Toward target:",
            "text": "how close you are to your daily profit target."
          },
          {
            "bold": "Rules armed:",
            "text": "how many of your rules are switched on."
          }
        ],
        "note": "Under the tiles, one bar runs from your loss limit on the left, through breakeven, to your profit target on the right, with a marker for where you are now."
      },
      {
        "heading": "Open positions and the rule panel",
        "list": [
          {
            "bold": "Open positions:",
            "text": "every open trade with its side, size, entry, stop and unrealised profit or loss. Open trades count toward your loss budget. When you have nothing open it says you are flat."
          },
          {
            "bold": "Rule panel:",
            "text": "one card for each rule you switched on, with its status against this account: Armed, Close, Triggered, Target hit or Alerts only, and a line such as how many trades you have left today."
          }
        ]
      },
      {
        "heading": "When the account is locked",
        "body": "The main card changes to a countdown: \"Trading resumes in\", the time the lock releases, and whether a rule started it or you did. While it runs, new orders are closed, rule and key changes are blocked, and your journal and reviews stay open."
      },
      {
        "heading": "The activity drawer",
        "body": "The Activity button opens a list of what the guard did in the last 24 hours: every trade and every lock, each with a one-line reason, such as \"Daily loss limit hit — account locked until your reset\". A second tab explains how each rule works."
      },
      {
        "heading": "Commitment controls",
        "body": "Two switches you set while calm. Neither can be undone by you.",
        "list": [
          {
            "bold": "Manual kill switch:",
            "text": "lock yourself out of the account for 3, 6 or 12 hours, or take a break of 1, 3 or 7 days. If a trade is open you choose between keeping it, with its stop loss and target, while every new trade is closed, or closing everything and locking now. There is no cancel. Only the clock ends it, or support if something real has happened."
          },
          {
            "bold": "Rule lock:",
            "text": "how long your active rules hold before you can edit them: Off, 3, 7 or 30 days. Seven days is the default."
          }
        ],
        "note": "The red Kill switch button in the top bar opens the same lockout from any page."
      }
    ]
  },
  {
    "slug": "troubleshooting",
    "navTitle": "Troubleshooting",
    "title": "Why is my exchange API key not working?",
    "intro": "Why an exchange API key gets rejected or stops enforcing, and how to fix it: a region mismatch, a read-only key, a disconnected key or a delayed feed.",
    "sections": [
      {
        "heading": "The exchange rejected the key when you connected",
        "body": "The connect screen names the reason when the exchange gives one. The usual causes:",
        "list": [
          {
            "bold": "Trading permission is not selected:",
            "text": "the key can read your account but cannot place or close orders. Make a new key with trading turned on. Never turn on withdrawals; we refuse a key that can withdraw."
          },
          {
            "bold": "Our IP is not whitelisted:",
            "text": "Delta Exchange, Shark Exchange, Bybit and Exness need our address, 13.205.214.83, added to the key. On CoinDCX it is optional, but if you bind the key to an IP it must be ours."
          },
          {
            "bold": "Wrong Delta region:",
            "text": "a Delta India key will not work as a Delta Global key, or the other way round. The error looks the same as a bad key, so check which site you made it on."
          },
          {
            "bold": "Brand-new Delta key:",
            "text": "Delta takes about five minutes to activate a new key. Wait, then try again."
          },
          {
            "bold": "Bybit demo or another Bybit site:",
            "text": "a Demo Trading key, or a key made on a different Bybit site, is not accepted. Make the key on the Bybit site you trade on."
          }
        ],
        "note": "Each exchange has its own step-by-step guide with screenshots. They are linked from the Setting up box on this page."
      },
      {
        "heading": "It says \"Alerts only\" or \"Watching only\"",
        "body": "Your key is connected but read-only. Everything looks normal and alerts still arrive, but we cannot close a position or lock the account. Replace it with a key that has trading permission and protection starts from your next trade.",
        "note": "If your plan has ended you see the same wording with a different explanation: the key is fine and the kill switch is off until the plan is active again."
      },
      {
        "heading": "\"Your API key was rejected\" after it had been working",
        "body": "The exchange has started refusing the key. It was revoked, deleted or has expired. We stop watching the account, so trades you open are not protected and we cannot see them close. Connect a new key on the Connect key page to switch the guard back on.",
        "list": [
          {
            "bold": "Trades marked \"Not tracked\":",
            "text": "the key stopped working while the trade was open, so we never saw it close. Its exit and result are unknown."
          },
          {
            "bold": "Trades marked \"Not blocked\":",
            "text": "a trade was opened during a lockout and we could not close it, for example because the key had been removed or the exchange refused the close. It counts as a trade."
          },
          {
            "bold": "Trades marked \"Not closed\":",
            "text": "a rule should have closed the trade but nothing could act on it."
          }
        ]
      },
      {
        "heading": "MetaTrader 4 or 5 will not connect",
        "list": [
          {
            "bold": "Use the trading password:",
            "text": "the main (master) password for the account, not the investor password. The investor password can only read, so we could not close a trade for you."
          },
          {
            "bold": "Copy the server name exactly:",
            "text": "it must match what MetaTrader shows on its login screen. If we cannot find it, we suggest the closest names to pick from."
          },
          {
            "bold": "Give it time:",
            "text": "the first connection can take up to 10 minutes. The page moves on by itself when the broker answers."
          },
          {
            "bold": "Still waiting after 10 minutes:",
            "text": "check the server name and password, then start over. It usually means the broker did not accept the login."
          }
        ]
      },
      {
        "heading": "Alerts are not arriving",
        "body": "Alerts are set up on the Alert channels page, in the menu under your name.",
        "list": [
          {
            "bold": "Telegram shows \"Waiting for Start\":",
            "text": "open the bot and press Start to finish linking."
          },
          {
            "bold": "WhatsApp shows \"Stopped\":",
            "text": "you replied STOP, so we stopped all messages. Send START to us on WhatsApp or switch it on again, then use Send test message."
          },
          {
            "bold": "Email is slow:",
            "text": "email often lands after the position is already closed. Use Telegram or WhatsApp for anything urgent."
          },
          {
            "bold": "You only get some alerts:",
            "text": "check \"How much to send\". On \"Critical only\" you will not get warnings."
          }
        ],
        "note": "The guard acts whether or not an alert reaches you. Alerts are how you find out that it did."
      },
      {
        "heading": "Other things you may see",
        "list": [
          {
            "bold": "Delayed or Reconnecting on Live guard:",
            "text": "no update has arrived for a few seconds while a position is open. The figures are the last ones we received, and the note clears by itself when the feed catches up."
          },
          {
            "bold": "CoinDCX spot trades missing:",
            "text": "expected. We read futures only. Spot is neither enforced nor carried into the tax centre."
          },
          {
            "bold": "An Exness index trade was not closed:",
            "text": "Exness does not let apps close index trades through its API, so no rule or lock can close one."
          },
          {
            "bold": "The kill switch button is greyed out:",
            "text": "it works once a key that can trade is connected and your plan is active."
          }
        ]
      }
    ]
  },
];

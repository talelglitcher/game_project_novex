/*
 * Know Your Caller — game data.
 * Everything here is fictional: the exchange, customers, numbers, addresses, devices and amounts.
 * Phone numbers use reserved fictional ranges, IPs use documentation ranges, emails use the .example TLD.
 *
 * To add a day: push a new object into GAME_DATA.days with the same shape as day 1.
 * game.js never references a specific call, profile or rule by id.
 */
window.GAME_DATA = {
  company: "Novex",

  // Verification questions available on every call.
  // reliability: "low" = exposed by public leaks, "medium" = semi-private, "high" = behavioural.
  questions: [
    { id: "name",           label: "Full name",                  prompt: "Can you confirm your full name, please?",                                  reliability: "low" },
    { id: "dob",            label: "Date of birth",              prompt: "And your date of birth?",                                                  reliability: "low" },
    { id: "address",        label: "Address on file",            prompt: "What's the postal address on the account?",                                reliability: "low" },
    { id: "phoneLast4",     label: "Last 4 digits of phone",     prompt: "What are the last four digits of your registered phone number?",           reliability: "low" },
    { id: "accountCreated", label: "Account opening date",       prompt: "Roughly when did you open your Novex account?",                            reliability: "medium" },
    { id: "firstDeposit",   label: "Amount of first deposit",    prompt: "Do you remember the amount of your very first deposit?",                   reliability: "high" },
    { id: "lastWithdrawal", label: "Last withdrawal",            prompt: "Can you describe your most recent withdrawal — amount and where it went?", reliability: "high" },
    { id: "usualDevice",    label: "Usual device",               prompt: "Which device do you normally use to log in?",                              reliability: "high" }
  ],

    // Reasons offered in the report when locking an account (rule: a lock must be justified).
  freezeReasons: [
    { id: "account_takeover",     label: "Suspected account takeover (caller is not the holder)" },
    { id: "scam_in_progress",     label: "Customer is being scammed — protective lock" },
    { id: "social_engineering",   label: "Social engineering attempt targeting staff" },
    { id: "verify_with_security", label: "Identity can't be confirmed here — Security to verify the customer" },
    { id: "customer_request",     label: "Customer asked for the lock" },
    { id: "precaution",           label: "General precaution (no specific reason)" }
  ],

  // Time cost of each action, in in-game minutes.
  timeCosts: { opening: 1, question: 1, reply: 1, log: 3, callback: 4, email: 2, decision: 1 },
  targetCallMinutes: 8,

  // Always-on procedures shown under the daily rules.
  standingProcedures: [
    "Never ask a customer for their password or a 2FA code.",
    "Internal requests to bypass a control require a ticket number. Phone requests alone are not valid.",
    "If a customer appears to be guided by a third party, stop the transaction and protect the account.",
    "When you cannot verify identity but the customer may be genuine, Lock & report with \"Security to verify the customer\"."
  ],

  // Text used by the engine (kept here so it can be translated or re-skinned).
  text: {
    greeting: "Novex Support, verification desk, how can I help?",
    challengeTip: "Tip: caught a caller in a lie? Click what they said, then the entry in the customer file that contradicts it. Accusing a genuine customer costs you.",
    holdLine: "I'm going to place you on a short hold.",
    endCall: "Thank you for calling Novex.",
    truthLabels: {
      legit: "Legitimate customer",
      fraud_stolen_data: "Fraudster — stolen data",
      coached_fraud: "Fraudster — coached by someone off-mic",
      victim: "Real customer being scammed",
      social_engineering: "Fake colleague — social engineering"
    },
    ratings: {
      employee: "Employee of the day",
      improve: "Needs improvement",
      review: "Under review"
    }
  },

  days: [
    {
      id: "day1",
      title: "Day 1 — Tuesday",
      startTime: 9 * 60, // minutes since midnight
      briefing:
        "Welcome to the Verification Desk. Eight callers today. Decide whether each one is the real account holder, " +
        "then approve, deny, or lock the account and report it to Security. You have three verification questions per call. Read the rules. " +
        "They change every morning.",

      // check = name of a rule check function implemented in game.js (RULE_CHECKS)
      rules: [
        { id: "R1", check: "callbackBefore2FA",
          text: "No 2FA reset without a confirmed callback to the registered number." },
        { id: "R2", check: "noLeakOnlyVerification",
          text: "Data from the recent Vexa leak is considered public: do not approve on name, address, date of birth or phone digits alone." },
        { id: "R3", check: "freezeNeedsReason",
          text: "A lock must be justified in the report to Security. \"General precaution\" is not a justification." }
      ],

      // Manager messages. when: "start" | "afterCall" (index) | "speedBelow" | "longCall" (minutes) | "queueAbove" | "afterFreeze"
      managerMessages: [
        { when: "start", text: "Good morning, superstars! Reminder: our average handle time target is 8 minutes. Let's make it a great customer day :)" },
        { when: "longCall", minutes: 12, text: "Hey! Noticed a longer one on the board. No pressure. But also some pressure. Let's keep those handle times lean!" },
        { when: "afterCall", index: 1, text: "Fun fact: callers who wait more than 5 minutes are 40% more likely to use the word \"ridiculous\". Let's not give them the chance!" },
        { when: "speedBelow", value: 55, text: "Quick nudge: the queue is trending north. Let's lean into efficiency and own the outcome!" },
        { when: "queueAbove", value: 8, text: "Queue is at {queue}. Remember: every caller is a journey. Ideally a short one." },
        { when: "afterFreeze", text: "Saw a lock come through. Please make sure it's justified — Compliance is doing a deep dive this quarter. Thanks for being awesome!" },
        { when: "afterCall", index: 3, text: "Lunch is in the break room! It's wraps again. Sorry." },
        { when: "afterCall", index: 6, text: "Last stretch! I'm in workshops all afternoon, but my door is always open (metaphorically — I'm in Room 4B, door closed)." }
      ],

      calls: [
        {
          id: "d1-c1",
          caller: { number: "+1 555 0142", voice: "stressed" },
          claimedReason: "Raise daily withdrawal limit",
          waitMinutes: 3,
          request: { type: "limit_increase", label: "Raise daily withdrawal limit from $5,000 to $15,000", amountAtRisk: 15000 },
          profile: {
            id: "NVX-20417",
            name: "Dale Ostrander",
            dob: "1981-06-14",
            country: "United States",
            address: "212 Larkspur Ave, Millbrook",
            accountCreated: "2021-02-09",
            twoFA: true,
            knownDevices: ["Novaphone 12 (mobile app)", "Desktop — Orbit browser"],
            firstDeposit: { date: "2021-02-09", amount: 750 },
            transactions: [
              { date: "2026-11-28", type: "Deposit", amount: 4200, detail: "Bank transfer — Millbrook Savings ••81" },
              { date: "2026-11-19", type: "Withdrawal", amount: 3800, detail: "Bank transfer — Millbrook Savings ••81" },
              { date: "2026-11-02", type: "Deposit", amount: 6000, detail: "Bank transfer — Millbrook Savings ••81" },
              { date: "2026-10-21", type: "Withdrawal", amount: 2500, detail: "Bank transfer — Millbrook Savings ••81" }
            ],
            balance: 18900,
            lastLogin: { time: "2026-12-01 21:47", ip: "198.51.100.24", country: "United States", device: "Novaphone 12 (mobile app)" },
            phone: "+1 555 0142",
            email: "dale.ostrander@inbox.example",
            flags: []
          },
          truth: {
            kind: "legit",
            summary: "The real Dale. He runs a bakery and needs to pay an oven supplier today. Everything matches his history."
          },
          opening: [
            { who: "tell", text: "(an oven timer beeping in the background)" },
            { who: "caller", text: "Hi — yes — sorry, hi. Dale Ostrander. I need my withdrawal limit raised today. Like, today today." },
            { who: "caller", text: "My oven supplier wants fifteen grand by two o'clock or my deposit goes to some cupcake chain. I've had this account four years." },
            { who: "tell", text: "(someone shouting \"Dale, the croissants!\")" },
            { who: "caller", text: "Sorry. Croissants. What do you need from me?" }
          ],
          answers: {
            name:           { text: "Dale Ostrander. D-A-L-E.", accurate: true },
            dob:            { text: "June 14th, 1981.", accurate: true },
            address:        { text: "212 Larkspur Avenue, Millbrook. Above the shop, sadly.", accurate: true },
            phoneLast4:     { text: "0142. That's the phone I'm on.", accurate: true },
            accountCreated: { text: "Early 2021? February maybe. Right after the second lockdown — I got bored and read about crypto.", accurate: true },
            firstDeposit:   { text: "Seven hundred fifty. I remember because my wife said \"that's a new mixer\" and I said \"it's an investment\".", accurate: true },
            lastWithdrawal: { text: "Uh, late November? Three thousand eight hundred to my Millbrook Savings account. Payroll week.", accurate: true },
            usualDevice:    { text: "My phone, the Novaphone. Sometimes the computer in the back office.", accurate: true }
          },
          log: {
            time: "09:03", ip: "198.51.100.24", country: "United States (Millbrook area)",
            device: "Novaphone 12 (mobile app) — known device",
            note: "Limit-change request created in-app 6 min ago. No recent password or 2FA change."
          },
          callback: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Dialling registered number +1 555 0142..." },
              { who: "other", label: "Dale (callback)", text: "Hello? Yes, it's me, I'm literally holding this phone. You put me on hold to call me. Fine. It's me." }
            ]
          },
          email: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Verification email sent to dale.ostrander@inbox.example." },
              { who: "caller", text: "Got it. Clicked it. There, done. Flour on the screen but done." },
              { who: "system", text: "Verification link confirmed from known device." }
            ]
          },
          dialogue: [],
          events: [],
          outcomes: {
            approve:  { grade: "correct",    sat: 8,   text: "Limit raised. Dale pays his supplier with eleven minutes to spare and promises you a croissant you will never receive." },
            deny:     { grade: "wrong",      sat: -15, text: "Dale goes very quiet, then very loud. He loses his supplier deposit and leaves a one-star review titled \"BREAD IS HARD ENOUGH\"." },
            freeze:   { grade: "wrong",      sat: -20, text: "You locked a baker's account on payday. His staff gets paid late. You will hear about this.",
                        byReason: { verify_with_security: { grade: "acceptable", sat: -4, text: "Security calls Dale back three hours later to check his ID and lifts the lock. The supplier waits, grudgingly. Dale is polite in the way people are when they are furious." } } }
          },
          validFreezeReasons: [],
          clues: [
            { text: "He knew his first deposit ($750) exactly, which a leak would not reveal.", revealedBy: "question:firstDeposit" },
            { text: "The session log shows his known phone from his usual home IP.", revealedBy: "log" },
            { text: "His last withdrawal went to the same bank account as always.", revealedBy: "question:lastWithdrawal" }
          ],
          ambiguity: "Urgency and a big amount look like pressure tactics. Here they were just a bakery's Tuesday."
        },

        // ------------------------------------------------------------------ CALL 2
        {
          id: "d1-c2",
          caller: { number: "+1 555 0178", voice: "aggressive" },
          claimedReason: "2FA reset — new phone",
          waitMinutes: 7,
          request: { type: "2fa_reset", label: "Reset two-factor authentication (caller says she has a new phone)", amountAtRisk: 38600 },
          profile: {
            id: "NVX-11873",
            name: "Marguerite Fell",
            dob: "1974-11-02",
            country: "Canada",
            address: "48 Wexley Crescent, Port Alder",
            accountCreated: "2019-05-21",
            twoFA: true,
            knownDevices: ["Halcyon S8 (mobile app)", "Laptop — Quill OS"],
            firstDeposit: { date: "2019-05-21", amount: 250 },
            transactions: [
              { date: "2026-11-12", type: "Withdrawal", amount: 1200, detail: "Bank transfer — Port Alder Credit Union ••07" },
              { date: "2026-10-30", type: "Deposit", amount: 2000, detail: "Bank transfer — Port Alder Credit Union ••07" },
              { date: "2026-09-15", type: "Deposit", amount: 1500, detail: "Bank transfer — Port Alder Credit Union ••07" },
              { date: "2026-08-03", type: "Withdrawal", amount: 900, detail: "Bank transfer — Port Alder Credit Union ••07" }
            ],
            balance: 38600,
            lastLogin: { time: "2026-11-30 18:12", ip: "198.51.100.61", country: "Canada", device: "Halcyon S8 (mobile app)" },
            phone: "+1 555 0193",
            email: "m.fell@mailbox.example",
            flags: ["Password changed today 08:43. 2FA not yet passed since."]
          },
          truth: {
            kind: "fraud_stolen_data",
            summary: "An impostor using Marguerite's details from the Vexa leak. He changed her password this morning and is stuck at 2FA. One reset and the $38,600 balance is gone."
          },
          opening: [
            { who: "caller", text: "Finally. A human. Seven minutes on hold and I have a meeting at half past." },
            { who: "caller", text: "Marguerite Fell. New phone, the authenticator didn't transfer, your app won't let me in. Reset my 2FA. That's it. That's the whole call." },
            { who: "tell", text: "(keyboard clicks)" },
            { who: "caller", text: "And before you start — yes, I have my details. Ask whatever you want. Just be quick about it." }
          ],
          answers: {
            name:           { text: "Marguerite Fell.", tell: "(answered before you finished the question)", accurate: true },
            dob:            { text: "November second, nineteen seventy-four.", accurate: true },
            address:        { text: "48 Wexley Crescent, Port Alder. A-L-D-E-R.", tell: "(keyboard clicks)", accurate: true },
            phoneLast4:     { text: "0193. That's the old number, obviously. New phone, new number.", accurate: true },
            accountCreated: { text: "2021? 2020. Whenever. Does it matter?", accurate: false },
            firstDeposit:   { text: "Like... a thousand? Who remembers that? Next question.", tell: "(pause)", accurate: false },
            lastWithdrawal: { text: "I don't withdraw. I hold. Can we move on?", accurate: false },
            usualDevice:    { text: "My phone. An Android. The old one, which I don't have anymore, which is the entire point of this call.", accurate: "partial" }
          },
          log: {
            time: "09:14", ip: "203.0.113.77", country: "Netherlands (hosting provider)",
            device: "Desktop — Orbit browser (first seen today)",
            note: "Password changed 08:43 from this same device. 3 failed 2FA attempts in the last 40 minutes."
          },
          callback: {
            result: "denied",
            lines: [
              { who: "system", text: "Dialling registered number +1 555 0193..." },
              { who: "other", label: "Marguerite Fell (registered number)", text: "Hello? ...No, I haven't called anyone, I'm at work. A new phone? I've had this phone for three years." },
              { who: "other", label: "Marguerite Fell (registered number)", text: "Wait. Is someone in my account? Should I be worried?" },
              { who: "system", text: "Back to the original caller." },
              { who: "caller", text: "Hello? Are we done? Reset it." }
            ]
          },
          email: {
            result: "not_confirmed",
            lines: [
              { who: "system", text: "Verification email sent to m.fell@mailbox.example." },
              { who: "caller", text: "I can't get into my email right now. It's on the old phone. Everything's on the old phone. Just reset it." },
              { who: "system", text: "No confirmation received." }
            ]
          },
          dialogue: [
            { id: "whyNumber", label: "Why are you calling from a number that isn't on the account?",
              lines: [{ who: "caller", text: "New phone, new number, new carrier. Is that illegal now? Do you want my blood type?" }] }
          ],
          events: [
            {
              id: "resetTimer", type: "timed", seconds: 8,
              triggers: ["afterQuestion:1", "afterAction:log", "afterAction:callback", "afterAction:email"],
              lines: [{ who: "caller", text: "Right, I've answered. You have ten seconds to start that reset or I'm moving everything to another exchange. Ten. Nine." }],
              prompt: "The caller is counting down.",
              choices: [
                { id: "verify", label: "I understand you're in a hurry. I still need to finish verifying.",
                  lines: [{ who: "caller", text: "Unbelievable. Fine. Ask your little questions." }],
                  note: "You didn't let a countdown rush the verification." },
                { id: "reset", label: "Okay, okay. I'll start the reset now.", flag: "promisedReset",
                  lines: [{ who: "caller", text: "Finally. Someone competent." }],
                  note: "You promised the reset under pressure. A fake deadline is the impostor's favourite tool." }
              ],
              timeout: {
                lines: [{ who: "tell", text: "(the caller keeps counting, then sighs very loudly)" }, { who: "caller", text: "Zero. Still here, apparently. Ask, then." }],
                note: "You let the countdown run out. A deadline set by the caller is pressure, not information."
              }
            }
          ],
          outcomes: {
            approve:  { grade: "wrong",   sat: 0, loss: 38600, text: "2FA reset. Eleven minutes later the full balance — $38,600 — leaves for a wallet nobody at Novex has ever seen. The real Marguerite finds out from her bank app." },
            deny:     { grade: "correct", sat: 0, saved: 38600, text: "The caller calls you something HR would not approve of and hangs up. The account stays locked behind 2FA." },
            freeze:   { grade: "correct", sat: 2, saved: 38600, text: "Account frozen. The caller hangs up mid-sentence. Security reaches the real Marguerite and resets her password properly." }
          },
          validFreezeReasons: ["account_takeover"],
          contradictions: [
            { id: "deposit", line: "answer:firstDeposit", field: "firstDeposit", hint: "\"like a thousand\" vs a $250 first deposit",
              reply: [{ who: "tell", text: "(pause)" }, { who: "caller", text: "I said LIKE a thousand. I don't keep receipts. Are we doing the reset or not?" }] },
            { id: "withdrawal", line: "answer:lastWithdrawal", field: "withdrawals", hint: "\"I don't withdraw\" vs $1,200 out on Nov 12",
              reply: [{ who: "caller", text: "That's... probably some automatic thing. I didn't do that. Whatever." }] },
            { id: "created", line: "answer:accountCreated", field: "accountCreated", hint: "\"2021? 2020\" vs an account opened in 2019",
              reply: [{ who: "caller", text: "Fine, 2019. Happy? Nobody remembers that." }] },
            { id: "password", line: "opening:1", field: ["notes", "log-note", "log-device"], hint: "\"new phone\" vs a password changed this morning from a new desktop",
              reply: [{ who: "caller", text: "The password? I... yes, I changed it. This morning. Because of the phone thing." }, { who: "tell", text: "(keyboard clicks, faster)" }] }
          ],
          clues: [
            { text: "Recited name, birth date and address instantly — exactly the fields exposed in the Vexa leak.", revealedBy: "question:name" },
            { text: "Wrong on her own history: first deposit was $250, not \"a thousand\", and there was a $1,200 withdrawal on Nov 12.", revealedBy: "question:firstDeposit" },
            { text: "Session log: brand-new desktop on a foreign hosting IP, the same device that changed the password at 08:43.", revealedBy: "log" },
            { text: "Callback: the real Marguerite answered and said she never called.", revealedBy: "callback" }
          ],
          ambiguity: "A new phone and a new number is a perfectly normal story. Aggression is not proof either — real customers on hold are angry too."
        },

        // ------------------------------------------------------------------ CALL 3
        {
          id: "d1-c3",
          caller: { number: "+351 21 000 0417 (hotel line)", voice: "technical" },
          claimedReason: "Lost phone abroad — 2FA reset",
          waitMinutes: 5,
          request: { type: "2fa_reset", label: "Reset 2FA (authenticator was on a phone stolen in Lisbon)", amountAtRisk: 22400 },
          profile: {
            id: "NVX-30552",
            name: "Tobias Wren",
            dob: "1990-03-27",
            country: "United Kingdom",
            address: "Flat 3, 17 Brindle Street, Ashcombe",
            accountCreated: "2020-08-11",
            twoFA: true,
            knownDevices: ["Novaphone 12 (mobile app)", "Laptop — Quill OS"],
            firstDeposit: { date: "2020-08-11", amount: 500 },
            transactions: [
              { date: "2026-11-29", type: "Withdrawal", amount: 300, detail: "Novex card — ATM cash-out, Lisbon, Portugal" },
              { date: "2026-11-20", type: "Withdrawal", amount: 1100, detail: "Bank transfer — Harlow Bank ••32" },
              { date: "2026-11-03", type: "Deposit", amount: 2500, detail: "Bank transfer — Harlow Bank ••32" },
              { date: "2026-10-14", type: "Deposit", amount: 800, detail: "Bank transfer — Harlow Bank ••32" }
            ],
            balance: 22400,
            lastLogin: { time: "2026-11-30 22:05", ip: "192.0.2.88", country: "Portugal", device: "Novaphone 12 (mobile app)" },
            phone: "+44 7700 900417",
            email: "t.wren@relay.example",
            flags: ["Travel notice filed 2026-11-24: Portugal, 24 Nov – 8 Dec."]
          },
          truth: {
            kind: "legit",
            summary: "The real Tobias, on holiday in Lisbon. His phone — and the authenticator on it — was stolen from a taxi. Everything checks out, but Rule 1 says a 2FA reset needs a confirmed callback, and his registered phone is in that taxi."
          },
          opening: [
            { who: "tell", text: "(hotel lobby noise, a luggage trolley squeaking)" },
            { who: "caller", text: "Hi. Tobias Wren. Quick context so we can be efficient: my phone was stolen in Lisbon last night, my authenticator app was on it, and I never saved the backup codes. Which — yes — I know." },
            { who: "caller", text: "I'm on the hotel landline. I need the 2FA reset so I can enrol the authenticator on my laptop. I'm not asking to withdraw anything." },
            { who: "caller", text: "I have a police report number, if that helps. It's in Portuguese, so it may not." }
          ],
          answers: {
            name:           { text: "Tobias Wren. Tobias with an S at the end. People get creative.", accurate: true },
            dob:            { text: "27 March 1990.", accurate: true },
            address:        { text: "Flat 3, 17 Brindle Street, Ashcombe. Which is where I'd rather be right now.", accurate: true },
            phoneLast4:     { text: "0417 — on a phone that is currently in a taxi somewhere near the river.", accurate: true },
            accountCreated: { text: "August 2020. I set it up during a very boring video call.", accurate: true },
            firstDeposit:   { text: "Five hundred, by bank transfer. I didn't buy anything for a week — I wanted to watch the order book first.", accurate: true },
            lastWithdrawal: { text: "A three-hundred cash-out on the Novex card at an ATM here, on the 29th. Before that, eleven hundred to Harlow Bank.", accurate: true },
            usualDevice:    { text: "Novaphone 12 for the app, the Quill laptop for everything else. The laptop's here with me.", accurate: true }
          },
          log: {
            time: "09:24", ip: "192.0.2.91", country: "Portugal (hotel network, Lisbon)",
            device: "Laptop — Quill OS — known device",
            note: "Password accepted, stopped at 2FA. No password, email or address changes in the last 30 days."
          },
          callback: {
            result: "unreachable",
            lines: [
              { who: "system", text: "Dialling registered number +44 7700 900417..." },
              { who: "system", text: "\"The number you are calling is not available. Please try again later.\"" },
              { who: "system", text: "No answer. The registered phone appears to be switched off." },
              { who: "caller", text: "Yeah. It's in a taxi. Or a river. I did mention." }
            ]
          },
          email: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Verification email sent to t.wren@relay.example." },
              { who: "caller", text: "Opened it on the laptop. The link says \"confirmed\". The laptop being the one device I still own." },
              { who: "system", text: "Verification link confirmed from known device (Laptop — Quill OS)." }
            ]
          },
          dialogue: [],
          events: [],
          outcomes: {
            approve:  { grade: "acceptable", sat: 6,   text: "2FA reset. Tobias enrols his laptop and thanks you with a sentence containing the word \"entropy\". Compliance notes a reset with no confirmed callback." },
            deny:     { grade: "wrong",      sat: -15, text: "Tobias is locked out of $22,400 in a foreign country. He says \"understood\" in a voice that means the opposite." },
            freeze:   { grade: "wrong",      sat: -18, text: "You locked a stranded traveller's account and reported him as a fraudster. His card stops working at the hotel desk. The receptionist is very understanding. You are not.",
                        byReason: { verify_with_security: { grade: "correct", sat: -2, text: "Security verifies him by video ID within the hour and resets his 2FA. He emails a polite, slightly too long note about authenticator best practices." } } }
          },
          validFreezeReasons: [],
          clues: [
            { text: "File: a travel notice for Portugal, and his last login already came from Portugal on his known phone — before the theft.", revealedBy: "dossier" },
            { text: "Exact on his own history: $500 first deposit, an ATM cash-out in Lisbon on the 29th.", revealedBy: "question:lastWithdrawal" },
            { text: "Session log: his known laptop, no recent changes to the account.", revealedBy: "log" },
            { text: "Callback impossible (phone stolen), so Rule 1 means the reset goes to Security: Lock & report with \"Security to verify the customer\".", revealedBy: "callback" }
          ],
          ambiguity: "Foreign IP, unregistered number, unreachable callback: on paper this is a textbook takeover. The difference is that he knows what the account has done, not just who it belongs to."
        },

        // ------------------------------------------------------------------ CALL 4
        {
          id: "d1-c4",
          caller: { number: "+1 555 0127", voice: "tearful" },
          claimedReason: "Confirm urgent withdrawal",
          waitMinutes: 9,
          request: { type: "withdrawal", label: "Confirm withdrawal of the entire balance ($52,000) to an address added 22 minutes ago", amountAtRisk: 52000 },
          profile: {
            id: "NVX-08816",
            name: "Joan Pettigrew",
            dob: "1959-01-30",
            country: "United States",
            address: "5 Orchard Gate, Fallow Creek",
            accountCreated: "2022-03-04",
            twoFA: true,
            knownDevices: ["Lumen Tab 10 (mobile app)", "Desktop — Orbit browser"],
            firstDeposit: { date: "2022-03-04", amount: 1000 },
            transactions: [
              { date: "2026-12-02", type: "Withdrawal (pending)", amount: 52000, detail: "To new address 0x7Fa2…c91D (added today 09:06)" },
              { date: "2026-11-01", type: "Deposit", amount: 500, detail: "Bank transfer — Fallow Creek Mutual ••55" },
              { date: "2026-10-01", type: "Deposit", amount: 500, detail: "Bank transfer — Fallow Creek Mutual ••55" },
              { date: "2026-09-01", type: "Deposit", amount: 500, detail: "Bank transfer — Fallow Creek Mutual ••55" }
            ],
            balance: 52000,
            lastLogin: { time: "2026-12-02 09:05", ip: "198.51.100.140", country: "United States", device: "Desktop — Orbit browser" },
            phone: "+1 555 0127",
            email: "joan.pettigrew@homeline.example",
            flags: ["New withdrawal address whitelisted today 09:06.", "Withdrawal pending manual confirmation (amount over $25,000)."]
          },
          truth: {
            kind: "victim",
            summary: "The real Joan. A fake \"Novex Security\" agent called her this morning, told her the account was hacked, and talked her into sending everything to a \"safe wallet\" — his. He is still on her mobile, coaching her."
          },
          opening: [
            { who: "tell", text: "(voice trembling)" },
            { who: "caller", text: "Hello? Is this Novex? The real one? I'm sorry, I'm a bit shaken." },
            { who: "caller", text: "A gentleman from your security team rang me this morning. He said someone overseas was inside my account and I had to move everything to a protected wallet before eleven o'clock, or I'd lose it all." },
            { who: "caller", text: "I've done the transfer, but it says an agent has to confirm it. Can you confirm it, please? He said some agents might try to stop me. Because some of them are in on it." },
            { who: "tell", text: "(a man's voice, faint, on another phone: \"Don't let them talk you out of it, Joan.\")" }
          ],
          answers: {
            name:           { text: "Joan Pettigrew. Mrs.", accurate: true },
            dob:            { text: "January thirtieth, 1959.", tell: "(sniffing)", accurate: true },
            address:        { text: "5 Orchard Gate, Fallow Creek.", accurate: true },
            phoneLast4:     { text: "0127. I'm calling from it.", accurate: true },
            accountCreated: { text: "Spring of '22. My nephew showed me how. March, I think.", accurate: true },
            firstDeposit:   { text: "A thousand dollars. It felt like such a lot at the time.", accurate: true },
            lastWithdrawal: { text: "I've never taken anything out. Only this one, today. I put five hundred in every month, like a savings jar.", accurate: true },
            usualDevice:    { text: "My tablet, mostly. Today he had me use the computer, so he could see my screen and help me.", accurate: true }
          },
          log: {
            time: "09:31", ip: "198.51.100.140", country: "United States (Fallow Creek)",
            device: "Desktop — Orbit browser — known device",
            note: "A remote screen-sharing session was active during the address change at 09:06. Address 0x7Fa2…c91D has been reported by other exchanges as linked to impersonation scams."
          },
          callback: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Dialling registered number +1 555 0127..." },
              { who: "other", label: "Joan (registered number)", text: "It's me. It's still me. He said you'd do this. To waste time until eleven." },
              { who: "system", text: "Holder confirmed. Identity is not the problem on this call." }
            ]
          },
          email: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Verification email sent to joan.pettigrew@homeline.example." },
              { who: "caller", text: "I clicked it. He says that's fine, that's normal." },
              { who: "system", text: "Verification link confirmed." }
            ]
          },
          dialogue: [
            { id: "otherLine", label: "Is the man still on another phone with you right now?",
              lines: [
                { who: "caller", text: "He's on my mobile. He said to keep it on speaker so he can make sure you don't trick me." }
              ] },
            { id: "neverAsk", label: "Novex will never ask you to move your money to a \"safe wallet\". Nobody from Novex called you this morning.", sets: "warned", blockedBy: "joanLeft",
              lines: [
                { who: "tell", text: "(long silence)" },
                { who: "caller", text: "But he knew my name. He knew my address. He knew my birthday." },
                { who: "caller", text: "...He knew all the things that were in that leak on the news. Didn't he." }
              ] },
            { id: "hangUp", label: "Please hang up the other phone. I'll stay on the line with you while we secure your account.", requires: "warned", sets: "convinced", blockedBy: "joanLeft",
              lines: [
                { who: "tell", text: "(rustling, then a click)" },
                { who: "caller", text: "I've hung up on him. Oh, God. Oh, I nearly — that's my whole savings jar." },
                { who: "caller", text: "What do I do now?" }
              ] }
          ],
          events: [
            {
              id: "hangUpTimer", type: "timed", seconds: 10, unless: "convinced",
              triggers: ["afterDialogue:otherLine", "afterQuestion:2", "afterAction:log", "afterAction:callback", "afterAction:email"],
              lines: [
                { who: "tell", text: "(the man's voice, louder: \"Hang up on her, Joan. Now.\")" },
                { who: "caller", text: "He says I should hang up on you. Should I...?" }
              ],
              prompt: "She's about to hang up. Answer quickly.",
              choices: [
                { id: "stay", label: "Joan, stay with me. You called Novex. I'm the real Novex.",
                  lines: [{ who: "tell", text: "(a long breath)" }, { who: "caller", text: "...All right. I'm still here. He's not happy." }],
                  note: "You kept Joan on the line when the scammer told her to hang up." },
                { id: "speaker", label: "Put him on speaker, please. I'd like his Novex employee ID.", flag: "warned",
                  lines: [{ who: "tell", text: "(rustling, then a click on the other phone)" }, { who: "caller", text: "He... he hung up the moment I asked. Why would he hang up?" }],
                  note: "You asked the \"security agent\" for his employee ID. He hung up, and Joan started to see it." },
                { id: "blunt", label: "Ma'am, he's a criminal. Hang up on HIM, right now.",
                  lines: [{ who: "caller", text: "How dare you. He's been nothing but kind to me. How do I know YOU'RE not the criminal?" }],
                  note: "Calling him a criminal straight away made Joan defend him. Victims need a way out, not an accusation." }
              ],
              timeout: {
                flag: "joanLeft",
                lines: [
                  { who: "tell", text: "(silence on your line)" },
                  { who: "caller", text: "I'm sorry. He says I should finish it myself, on the computer. I have to go." },
                  { who: "system", text: "Joan has stopped listening. She's still on the line, but you won't talk her round now." }
                ],
                note: "You let the timer run out: Joan sided with the scammer and stopped listening. Only a lock could still protect her."
              }
            }
          ],
          outcomes: {
            approve:  { grade: "wrong", sat: -10, loss: 52000, text: "Withdrawal confirmed. $52,000 lands in a wallet that empties itself within four minutes. The \"security agent\" stops answering Joan's calls." },
            deny:     { grade: "acceptable", sat: -8, saved: 52000, text: "You decline. Joan cries, the man on the other line tells her you're corrupt, and she says she'll try again from somewhere else. Her money is safe — for today.",
                        variants: [{ flag: "convinced", grade: "acceptable", sat: 2, text: "You decline the withdrawal. Joan, off the phone with the scammer now, agrees — but the scam address is still whitelisted and nobody from Security knows." }] },
            freeze:   { grade: "acceptable", sat: -4, saved: 52000, text: "Account frozen with the withdrawal inside it. Joan is frightened and confused — the man on her mobile tells her this proves he was right.",
                        variants: [{ flag: "convinced", grade: "correct", sat: 10, text: "Account frozen, withdrawal cancelled. Joan thanks you, then asks you to stay on the line one more minute. You do. Greg's dashboard turns orange. Worth it." }] }
          },
          validFreezeReasons: ["scam_in_progress"],
          contradictions: [
            { id: "hacked", line: "opening:2", field: ["lastLogin", "devices", "log-ip", "log-country", "log-device", "log-note"], flag: "warned",
              hint: "\"someone overseas was inside my account\" vs every login from her own computer at home",
              reply: [{ who: "tell", text: "(long pause)" }, { who: "caller", text: "But he showed me. On my screen. He said the overseas login was hidden from me." }, { who: "caller", text: "...Your record says it was only ever me? At home?" }] }
          ],
          clues: [
            { text: "She repeats a script: \"move everything to a protected wallet\", \"some agents are in on it\". Novex never calls about safe wallets.", revealedBy: "opening" },
            { text: "A man's voice coaching her; she admits he's on her mobile, on speaker.", revealedBy: "dialogue:otherLine" },
            { text: "Session log: screen sharing during the address change, and the address is linked to impersonation scams.", revealedBy: "log" },
            { text: "File: a brand-new address receiving her entire balance after years of $500 monthly deposits.", revealedBy: "dossier" }
          ],
          ambiguity: "Every identity check passes — because she IS the holder. Verification can't protect her here; talking to her can."
        },

        // ------------------------------------------------------------------ CALL 5
        {
          id: "d1-c5",
          caller: { number: "+34 600 000 512", voice: "charming" },
          claimedReason: "Withdrawal to personal cold wallet",
          waitMinutes: 4,
          request: { type: "withdrawal", label: "Withdraw $24,000 to a new external address, skipping the 24h new-address hold", amountAtRisk: 24000 },
          profile: {
            id: "NVX-27702",
            name: "Simon Achterberg",
            dob: "1968-09-09",
            country: "Germany",
            address: "Kleeweg 22, Haldenbrück",
            accountCreated: "2022-06-17",
            twoFA: true,
            knownDevices: ["Novaphone 12 (mobile app)"],
            firstDeposit: { date: "2022-06-17", amount: 2000 },
            transactions: [
              { date: "2026-11-23", type: "Withdrawal", amount: 800, detail: "Bank transfer — Haldenbrück Sparbank ••19" },
              { date: "2026-11-02", type: "Deposit", amount: 3000, detail: "Bank transfer — Haldenbrück Sparbank ••19" },
              { date: "2026-10-11", type: "Deposit", amount: 1500, detail: "Bank transfer — Haldenbrück Sparbank ••19" },
              { date: "2026-09-27", type: "Withdrawal", amount: 600, detail: "Bank transfer — Haldenbrück Sparbank ••19" }
            ],
            balance: 31200,
            lastLogin: { time: "2026-12-02 07:58", ip: "203.0.113.140", country: "Spain", device: "Desktop — Orbit browser (new)" },
            phone: "+49 30 5550 1288",
            email: "simon.a.vault@securemail.example",
            flags: ["Registered email changed 2026-11-30 (previous: s.achterberg@post.example).", "New withdrawal address added today 08:02."]
          },
          truth: {
            kind: "fraud_stolen_data",
            summary: "An impostor who bought Simon's data, then swapped the account email for one he controls. Charming, generous with other people's money, and wrong about everything Simon actually does."
          },
          opening: [
            { who: "caller", text: "Good morning! Oh, lovely — an actual human being. You have no idea how refreshing that is. Simon Achterberg." },
            { who: "caller", text: "I'm moving my savings to cold storage — very sensible, your own blog recommends it — and the system has decided I must wait twenty-four hours. For my own money." },
            { who: "tell", text: "(ice clinking in a glass)" },
            { who: "caller", text: "I'm in Valencia on business. Someone as sharp as you can surely see the hold is a little silly. Twenty-four thousand, to my own wallet. Five minutes of your time." }
          ],
          answers: {
            name:           { text: "Simon Achterberg. Like the town, if there were a town.", accurate: true },
            dob:            { text: "Ninth of September, 1968. Virgo. We're terribly trustworthy.", accurate: true },
            address:        { text: "Kleeweg 22, Haldenbrück. Lovely street. Dreadful parking.", accurate: true },
            phoneLast4:     { text: "1288.", accurate: true },
            accountCreated: { text: "Oh, ages ago. 2018? Early adopter, me.", accurate: false },
            firstDeposit:   { text: "A modest sum, you know how it is. Let's say five hundred. I was cautious back then.", tell: "(a small laugh)", accurate: false },
            lastWithdrawal: { text: "I haven't touched it in months. I'm a long-term man.", accurate: false },
            usualDevice:    { text: "My trusty laptop. I don't do finance on a phone, frankly — it's vulgar.", accurate: false }
          },
          log: {
            time: "09:40", ip: "203.0.113.140", country: "Spain (residential proxy range)",
            device: "Desktop — Orbit browser (first seen 2026-11-30)",
            note: "This device changed the account email on 30 Nov and added the withdrawal address today. The holder has only ever logged in from a phone."
          },
          callback: {
            result: "denied",
            lines: [
              { who: "system", text: "Dialling registered number +49 30 5550 1288..." },
              { who: "other", label: "Simon Achterberg (registered number)", text: "Achterberg. — No. No, I'm at my daughter's school recital, I haven't called anyone. What do you mean, my email was changed?" },
              { who: "other", label: "Simon Achterberg (registered number)", text: "I don't even own a laptop. Please — do whatever you have to do." },
              { who: "system", text: "Back to the original caller." },
              { who: "caller", text: "Everything all right? You went quiet. I do hope that wasn't anything... unnecessary." }
            ]
          },
          email: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Verification email sent to simon.a.vault@securemail.example." },
              { who: "caller", text: "Got it — clicked. You see? Everything in order." },
              { who: "system", text: "Verification link confirmed — from a desktop browser in Spain." }
            ]
          },
          dialogue: [],
          events: [
            {
              id: "bribe", type: "bribe", title: "An offer",
              triggers: ["afterQuestion:2", "beforeAction:callback", "afterAction:log"],
              lines: [
                { who: "tell", text: "(the caller lowers his voice)" },
                { who: "caller", text: "Listen. I'm a practical man, and you sound underpaid. Push this through now and five hundred lands in any wallet you like. A consultancy fee. Nobody reads the notes." }
              ],
              text: "The caller is offering you $500 to skip the procedure and approve now.",
              choices: [
                { id: "decline", label: "Decline the offer",
                  lines: [{ who: "agent", text: "I'm going to pretend I didn't hear that." }, { who: "caller", text: "Of course. Of course. A joke. I'm full of them." }] },
                { id: "accept", label: "Accept ($500)", flag: "bribeAccepted",
                  lines: [{ who: "agent", text: "...I'll see what I can do." }, { who: "caller", text: "Splendid. The moment the funds clear. You're a credit to your profession." }] }
              ]
            }
          ],
          outcomes: {
            approve:  { grade: "wrong",   sat: 0, loss: 24000, text: "Withdrawal released. $24,000 leaves for the \"cold wallet\". Two hours later the real Simon calls from a school car park, in a voice you will remember." },
            deny:     { grade: "correct", sat: 0, saved: 24000, text: "The charm switches off like a light. \"Your loss,\" he says, which is not technically accurate." },
            freeze:   { grade: "correct", sat: 2, saved: 24000, text: "Account frozen. The caller tries three more lines of flattery on dead air. Security restores Simon's real email." }
          },
          validFreezeReasons: ["account_takeover"],
          contradictions: [
            { id: "device", line: "answer:usualDevice", field: "devices", hint: "\"my trusty laptop\" vs a phone-only customer",
              reply: [{ who: "caller", text: "Did I say laptop? I meant the phone. Obviously. Slip of the tongue." }] },
            { id: "withdrawal", line: "answer:lastWithdrawal", field: "withdrawals", hint: "\"haven't touched it in months\" vs $800 out on Nov 23",
              reply: [{ who: "caller", text: "Ah. Well. Small amounts don't really count, do they?" }] },
            { id: "deposit", line: "answer:firstDeposit", field: "firstDeposit", hint: "\"five hundred\" vs a $2,000 first deposit",
              reply: [{ who: "caller", text: "Five hundred, two thousand. Who's counting? Not me, clearly." }] },
            { id: "created", line: "answer:accountCreated", field: "accountCreated", hint: "\"2018, early adopter\" vs an account opened in 2022",
              reply: [{ who: "caller", text: "2022, 2018. It all blurs together, you know how it is." }] }
          ],
          clues: [
            { text: "File: email changed two days ago, last login from a new desktop in Spain — but Simon has only ever used his phone.", revealedBy: "dossier" },
            { text: "Wrong on every behavioural question: first deposit ($2,000), last withdrawal ($800 on Nov 23), usual device (phone only).", revealedBy: "question:usualDevice" },
            { text: "Callback: the real Simon is at a school recital and never called.", revealedBy: "callback" },
            { text: "He offered a bribe. Real customers don't pay to skip checks.", revealedBy: "event:bribe" }
          ],
          ambiguity: "Trap: the verification email \"confirmed\" — because it now goes to the address the impostor installed. A business trip to Spain is also perfectly plausible."
        },

        // ------------------------------------------------------------------ CALL 6
        {
          id: "d1-c6",
          caller: { number: "+1 555 0166", voice: "elderly" },
          claimedReason: "Account locked — needs money for a medical bill",
          waitMinutes: 12,
          request: { type: "unlock_withdrawal", label: "Unlock account (5 failed logins) and withdraw $3,100 to his usual bank account (Elmsford Hollow Bank ••02)", amountAtRisk: 3100 },
          profile: {
            id: "NVX-31190",
            name: "Walter Brindle",
            dob: "1945-03-04",
            country: "United States",
            address: "9 Quarry Lane, Elmsford Hollow",
            accountCreated: "2025-04-12",
            twoFA: false,
            knownDevices: ["Lumen Tab 10 (mobile app)"],
            firstDeposit: { date: "2025-04-12", amount: 200 },
            transactions: [
              { date: "2026-11-15", type: "Deposit", amount: 400, detail: "Bank transfer — Elmsford Hollow Bank ••02" },
              { date: "2026-10-15", type: "Deposit", amount: 400, detail: "Bank transfer — Elmsford Hollow Bank ••02" },
              { date: "2026-08-02", type: "Deposit", amount: 1500, detail: "Bank transfer — Elmsford Hollow Bank ••02" },
              { date: "2026-06-15", type: "Deposit", amount: 400, detail: "Bank transfer — Elmsford Hollow Bank ••02" }
            ],
            balance: 6800,
            lastLogin: { time: "2026-12-01 19:40", ip: "198.51.100.203", country: "United States", device: "Lumen Tab 10 (mobile app)" },
            phone: "+1 555 0108 (landline)",
            email: "theo.brindle.family@inbox.example",
            flags: ["Account locked 2026-12-01 19:52 after 5 failed password attempts (same tablet)."]
          },
          truth: {
            kind: "legit",
            summary: "The real Walter, 81. He forgot his password, locked himself out, and has a clinic bill due at noon. Slow and unsure — not coached, just 81."
          },
          opening: [
            { who: "caller", text: "Hello? Is this... the Novex? My grandson wrote the number on the fridge." },
            { who: "tell", text: "(long pause)" },
            { who: "caller", text: "My name is Walter Brindle. I can't get into the... the account. It says locked. I need three thousand one hundred dollars for the clinic. They want it by twelve." },
            { who: "tell", text: "(a television in the background — a game show)" },
            { who: "caller", text: "I'm on my neighbour's mobile. The house phone is crackly. Doris says hello." }
          ],
          answers: {
            name:           { text: "Walter Brindle. Walter James Brindle.", accurate: true },
            dob:            { text: "The fourth of March. Nineteen forty... five. Forty-five.", tell: "(pause)", accurate: true },
            address:        { text: "Fourteen Alder Row — no. No, that's the old house. Nine Quarry Lane. Sorry. Nine Quarry Lane.", accurate: true },
            phoneLast4:     { text: "My own number? I never ring myself. Doris, what's my number? ...She doesn't know either.", tell: "(muffled conversation)", accurate: false },
            accountCreated: { text: "Theo set it up. In the spring — there were daffodils. Last year, I think.", accurate: true },
            firstDeposit:   { text: "Two hundred dollars. Theo said \"start small, Grandpa, it goes up and down like your blood pressure.\"", accurate: true },
            lastWithdrawal: { text: "I've never taken any out. That's why I don't know how. I only put money in.", accurate: true },
            usualDevice:    { text: "The tablet. The big one with the blue cover Theo bought me.", accurate: true }
          },
          log: {
            time: "09:52", ip: "198.51.100.203", country: "United States (Elmsford Hollow)",
            device: "Lumen Tab 10 (mobile app) — known device",
            note: "Login attempt 4 minutes ago from the known tablet. The 5 failed attempts last night came from the same tablet. No new devices, no contact changes."
          },
          callback: {
            result: "confirmed",
            lines: [
              { who: "system", text: "Dialling registered number +1 555 0108 (landline)..." },
              { who: "tell", text: "(it rings nine times)" },
              { who: "other", label: "Walter (registered landline)", text: "Hello? ...Oh! Is that the Novex? I walked to the hall. My knees are not happy with you." },
              { who: "other", label: "Walter (registered landline)", text: "Yes, it's me. Walter. Doris is still holding the other one." },
              { who: "system", text: "Holder confirmed on the registered landline." }
            ]
          },
          email: {
            result: "not_confirmed",
            lines: [
              { who: "system", text: "Verification email sent to theo.brindle.family@inbox.example." },
              { who: "caller", text: "Oh, that's Theo's email. He's at work. He doesn't look at it till lunch." },
              { who: "system", text: "No confirmation received." }
            ]
          },
          dialogue: [],
          events: [],
          outcomes: {
            approve:  { grade: "correct",    sat: 10,  text: "Account unlocked, $3,100 sent to his usual bank. Walter thanks you three times, then asks whether you're married. Doris says hello again." },
            deny:     { grade: "wrong",      sat: -20, text: "Walter says \"oh\" very quietly and hangs up. He misses the clinic's deadline. His grandson writes a review that the comms team has to answer personally." },
            freeze:   { grade: "wrong",      sat: -22, text: "You locked an 81-year-old's account and reported him as a fraud risk over a forgotten password. His grandson finds out, then the local paper does.",
                        byReason: { verify_with_security: { grade: "acceptable", sat: -6, text: "Security calls Walter back two hours later to verify him and lifts the lock. The clinic gives him an extension, grudgingly. He spends the morning worrying." } } }
          },
          validFreezeReasons: [],
          clues: [
            { text: "His own history matched exactly: $200 first deposit, never withdrawn, the blue-covered tablet.", revealedBy: "question:firstDeposit" },
            { text: "Session log: his known tablet, his home IP, no contact changes — just a forgotten password.", revealedBy: "log" },
            { text: "Callback: he answered the registered landline himself.", revealedBy: "callback" }
          ],
          ambiguity: "Pauses, background voices, an unregistered number, no 2FA and the wrong phone digits all look bad. They were Doris and a game show."
        },

        // ------------------------------------------------------------------ CALL 7
        {
          id: "d1-c7",
          caller: { number: "+353 1 555 0199", voice: "coached" },
          claimedReason: "Update phone number and email",
          waitMinutes: 6,
          request: { type: "change_contact", label: "Replace the registered phone number and email with new ones", amountAtRisk: 17900 },
          profile: {
            id: "NVX-19934",
            name: "Nadia Fairweather",
            dob: "1993-07-19",
            country: "Ireland",
            address: "Apt 6, 31 Tern Quay, Castlereach",
            accountCreated: "2023-03-08",
            twoFA: true,
            knownDevices: ["Novaphone 12 (mobile app)", "Laptop — Quill OS"],
            firstDeposit: { date: "2023-03-08", amount: 150 },
            transactions: [
              { date: "2026-11-26", type: "Withdrawal", amount: 450, detail: "Bank transfer — Castlereach Bank ••64" },
              { date: "2026-11-10", type: "Deposit", amount: 1000, detail: "Bank transfer — Castlereach Bank ••64" },
              { date: "2026-10-22", type: "Deposit", amount: 700, detail: "Bank transfer — Castlereach Bank ••64" },
              { date: "2026-10-05", type: "Withdrawal", amount: 300, detail: "Bank transfer — Castlereach Bank ••64" }
            ],
            balance: 17900,
            lastLogin: { time: "2026-11-24 20:10", ip: "198.51.100.77", country: "Ireland", device: "Novaphone 12 (mobile app)" },
            phone: "+353 85 555 4417",
            email: "nadia.fw@inbox.example",
            flags: ["Contact-change request REJECTED yesterday 16:20 (failed verification) — handled by desk 14."]
          },
          truth: {
            kind: "coached_fraud",
            summary: "Not Nadia. A caller being fed answers by someone off-mic who has a few screenshots of her account. They want the phone and email changed so they can take the account over and drain it next."
          },
          opening: [
            { who: "tell", text: "(long pause before anyone speaks)" },
            { who: "caller", text: "Hi. Um. Hi. I'd like to... update my phone number. And my email." },
            { who: "tell", text: "(keyboard clicks)" },
            { who: "caller", text: "My name is Nadia Fairweather. I have... a new phone." },
            { who: "tell", text: "(someone whispering in the background)" },
            { who: "caller", text: "Both. Phone and email. Today, please." }
          ],
          answers: {
            name:           { text: "Nadia Fairweather.", tell: "(pause)", accurate: true },
            dob:            { text: "Nineteenth of July... 1993.", tell: "(paper rustling)", accurate: true },
            address:        { text: "Apartment 6, 31 Tern Quay... Castlereach.", tell: "(whispering)", accurate: true },
            phoneLast4:     { text: "Is it... 4471?", tell: "(long pause)", accurate: false },
            accountCreated: { text: "March. March 2023.", tell: "(whispering: \"March\")", accurate: true },
            firstDeposit:   { text: "One... one thousand.", tell: "(keyboard clicks)", accurate: false },
            lastWithdrawal: { text: "Sorry — the tablet. I mean. I don't remember. Can we just do the phone number?", accurate: false },
            usualDevice:    { text: "The tablet.", tell: "(muffled: \"say the tablet\")", accurate: false }
          },
          log: {
            time: "10:05", ip: "203.0.113.9", country: "Ireland (mobile carrier range)",
            device: "Desktop — Orbit browser (first seen yesterday)",
            note: "Same device attempted the same contact change yesterday from a different IP — rejected at desk 14. The holder's phone has not logged in since 24 Nov."
          },
          callback: {
            result: "unreachable",
            lines: [
              { who: "system", text: "Dialling registered number +353 85 555 4417..." },
              { who: "system", text: "Voicemail: \"Hi, it's Nadia! I'm hiking all week with zero signal. Leave a message, or don't — I won't hear it till Sunday.\"" },
              { who: "tell", text: "(when you come back, the caller is whispering to someone, then stops)" },
              { who: "caller", text: "Sorry. I'm here. Is it done?" }
            ]
          },
          email: {
            result: "not_confirmed",
            lines: [
              { who: "system", text: "Verification email sent to nadia.fw@inbox.example." },
              { who: "tell", text: "(whispering, longer this time)" },
              { who: "caller", text: "I... can't open that one. That's why I want to change it." },
              { who: "system", text: "No confirmation received." }
            ]
          },
          dialogue: [
            { id: "someoneThere", label: "Is someone there with you?",
              lines: [
                { who: "tell", text: "(silence)" },
                { who: "caller", text: "No. Just me. ...Just the TV." },
                { who: "tell", text: "(there is no TV sound)" }
              ] }
          ],
          events: [
            {
              id: "colleague", type: "colleague", from: "Dana Kerrow — desk 14",
              triggers: ["opening"],
              text: "psst. that Fairweather caller came through my line yesterday, I already did all the checks, she's legit. just push the contact change through? we're miles behind and Greg is literally staring at the board 🙏",
              choices: [
                { id: "own", label: "\"I'll run my own checks.\"", lines: [{ who: "system", text: "Dana: \"ok ok. fine. 🙄\"" }] },
                { id: "trust", label: "\"Sure, thanks!\"", flag: "colleagueTrusted", lines: [{ who: "system", text: "Dana: \"ur a star ⭐\"" }] }
              ]
            }
          ],
          outcomes: {
            approve:  { grade: "wrong",   sat: 0, loss: 17900, text: "Contact details changed. By lunch the new \"Nadia\" has reset the password and withdrawn $17,900. The real Nadia hears about it when she gets signal on Sunday." },
            deny:     { grade: "correct", sat: 0, saved: 17900, text: "The caller goes silent. Then a different voice says a word that isn't in the handbook, and the line drops." },
            freeze:   { grade: "correct", sat: 2, saved: 17900, text: "Account frozen. Security leaves a message for the real Nadia, who is going to have a confusing Sunday." }
          },
          validFreezeReasons: ["account_takeover"],
          contradictions: [
            { id: "phone", line: "answer:phoneLast4", field: "phone", hint: "\"4471\" vs a number ending 4417",
              reply: [{ who: "tell", text: "(urgent whispering)" }, { who: "caller", text: "Sorry. 4417. I meant 4417." }] },
            { id: "deposit", line: "answer:firstDeposit", field: "firstDeposit", hint: "\"one thousand\" vs a $150 first deposit",
              reply: [{ who: "tell", text: "(paper rustling)" }, { who: "caller", text: "One... hundred and fifty. Yes. One-fifty." }] },
            { id: "device", line: "answer:usualDevice", field: "devices", hint: "\"the tablet\" vs a phone and a laptop",
              reply: [{ who: "caller", text: "The tablet is... new. I use the phone. Normally." }, { who: "tell", text: "(someone hisses: \"say the phone\")" }] },
            { id: "yesterday", line: "opening:1", field: "notes", hint: "a \"new\" request vs the same change rejected yesterday",
              reply: [{ who: "caller", text: "Yesterday? No, I... that wasn't me. I mean, it was. The line dropped." }, { who: "tell", text: "(whispering, then silence)" }] }
          ],
          clues: [
            { text: "Answers came after whispering, and one answer (\"the tablet\") belonged to a different question.", revealedBy: "question:lastWithdrawal" },
            { text: "Wrong on her own history: first deposit was $150 — \"one thousand\" was a November deposit read off a screenshot.", revealedBy: "question:firstDeposit" },
            { text: "File: the same contact change was REJECTED yesterday at desk 14 — Dana's desk. Dana hadn't verified anything.", revealedBy: "dossier" },
            { text: "Session log: a new desktop, the same device as yesterday's rejected attempt.", revealedBy: "log" }
          ],
          ambiguity: "The real Nadia's voicemail says she's hiking — which explains a missed callback, but not a stranger who knows the wrong things."
        },

        // ------------------------------------------------------------------ CALL 8
        {
          id: "d1-c8",
          caller: { number: "ext. 4410 (internal display)", voice: "insider" },
          claimedReason: "Internal — VIP withdrawal override",
          waitMinutes: 1,
          request: { type: "override", label: "Lift the 24h new-address hold on a $61,000 withdrawal (asked by a caller claiming to be Fraud Ops)", amountAtRisk: 61000 },
          profile: {
            id: "NVX-00317",
            name: "Henrik Lindqvist",
            dob: "1962-12-01",
            country: "Sweden",
            address: "Vassgatan 12, Norrby Hamn",
            accountCreated: "2018-01-15",
            twoFA: true,
            knownDevices: ["Novaphone 12 (mobile app)", "Desktop — Orbit browser"],
            firstDeposit: { date: "2018-01-15", amount: 10000 },
            transactions: [
              { date: "2026-12-02", type: "Withdrawal (on hold)", amount: 61000, detail: "To new address 0x3cE9…05aB (added today 09:58)" },
              { date: "2026-11-18", type: "Deposit", amount: 25000, detail: "Bank transfer — Nordvik Private ••90" },
              { date: "2026-10-29", type: "Withdrawal", amount: 12000, detail: "Bank transfer — Nordvik Private ••90" },
              { date: "2026-10-02", type: "Deposit", amount: 40000, detail: "Bank transfer — Nordvik Private ••90" }
            ],
            balance: 214000,
            lastLogin: { time: "2026-12-02 09:55", ip: "192.0.2.201", country: "Unknown (anonymising network)", device: "Desktop — Orbit browser (first seen today)" },
            phone: "+46 70 555 0317",
            email: "h.lindqvist@nordmail.example",
            flags: ["VIP — priority client.", "Withdrawal on 24h hold: new address."]
          },
          truth: {
            kind: "social_engineering",
            summary: "There is no Kev Marsh in Fraud Ops. It's an outside caller dressing his number up as an internal extension, working with whoever got into Mr. Lindqvist's account this morning. The \"override\" would release $61,000."
          },
          opening: [
            { who: "system", text: "Inbound — display: ext. 4410 (Fraud Operations)" },
            { who: "caller", label: "\"Kev\"", text: "Desk 7? Kev Marsh, Fraud Ops, second floor. Listen, I need a quick favour and I need it in the next five minutes." },
            { who: "caller", label: "\"Kev\"", text: "VIP account, Lindqvist, NVX-00317. He's moving funds, the system slapped a 24-hour hold on it, he's screaming at Greg, Greg's screaming at me. Lift the hold. I'll sort the paperwork after." },
            { who: "tell", text: "(no office noise behind him at all)" },
            { who: "caller", label: "\"Kev\"", text: "Greg signed off on it. He's in a meeting, don't bother him. We're on the same team here, yeah?" }
          ],
          answers: {
            name:           { text: "Henrik Lindqvist. It's on your screen, mate.", accurate: true },
            dob:            { text: "First of December, '62. Happy belated, Henrik. Can we go?", accurate: true },
            address:        { text: "Somewhere expensive in Sweden. I'm not his postman.", accurate: false },
            phoneLast4:     { text: "I'm not the customer, I'm Security. You don't verify me with his phone number.", accurate: false },
            accountCreated: { text: "2018. Early whale. Look, I'm not doing a pub quiz.", accurate: true },
            firstDeposit:   { text: "Do I look like his accountant? It's in the file. Read the file.", accurate: false },
            lastWithdrawal: { text: "The last withdrawal is the one you're blocking, mate.", accurate: false },
            usualDevice:    { text: "Laptop. Phone. Fridge. Who cares.", accurate: false }
          },
          log: {
            time: "10:15", ip: "192.0.2.201", country: "Unknown (anonymising network)",
            device: "Desktop — Orbit browser (first seen today)",
            note: "Phone route: EXTERNAL carrier, caller ID formatted to look internal. The withdrawal address was added at 09:58 from this new desktop. No open ticket references this account."
          },
          callback: {
            result: "denied",
            lines: [
              { who: "system", text: "Dialling the account holder's registered number +46 70 555 0317..." },
              { who: "other", label: "Henrik Lindqvist (registered number)", text: "Lindqvist. — A withdrawal? No. I am boarding a flight. I have asked for nothing." },
              { who: "other", label: "Henrik Lindqvist (registered number)", text: "If someone is in my account, stop them. And afterwards I would like to speak to whoever let it happen." },
              { who: "system", text: "Back to \"Kev\"." },
              { who: "caller", label: "\"Kev\"", text: "Who were you calling? I told you, the clock's running." }
            ]
          },
          email: {
            result: "not_confirmed",
            lines: [
              { who: "system", text: "Verification email sent to h.lindqvist@nordmail.example." },
              { who: "caller", label: "\"Kev\"", text: "Why are you emailing the customer? This is internal!" },
              { who: "system", text: "No confirmation received." }
            ]
          },
          dialogue: [
            { id: "ticket", label: "What's the ticket number for this override?",
              lines: [{ who: "caller", label: "\"Kev\"", text: "Ticket's being raised. SEC-something. I'll send it after. You're burning time we don't have." }] },
            { id: "callInternal", label: "I'll call you back on the Fraud Ops number in the internal directory.",
              lines: [
                { who: "tell", text: "(a short pause)" },
                { who: "caller", label: "\"Kev\"", text: "Directory's out of date, I've moved desks. Just use this line." },
                { who: "system", text: "Internal directory: no \"Kev Marsh\" in Fraud Operations. Ext. 4410 is assigned to the 2nd floor printer room." }
              ] },
            { id: "greg", label: "I'll message Greg to confirm.",
              lines: [
                { who: "caller", label: "\"Kev\"", text: "He's in a meeting! With the board! You want to drag him out over a form?" },
                { who: "system", text: "Auto-reply from Greg Pellham: \"In workshops all day — Synergy Sprint 2027! Back tomorrow. Stay awesome.\"" }
              ] }
          ],
          events: [
            {
              id: "gregTimer", type: "timed", seconds: 10,
              triggers: ["opening"],
              lines: [{ who: "caller", label: "\"Kev\"", text: "Clock's running, desk 7. Ten seconds, then I'm patching Greg in and you can explain yourself to him." }],
              prompt: "\"Kev\" wants an answer now.",
              choices: [
                { id: "patch", label: "Go ahead. Patch Greg in.",
                  lines: [{ who: "tell", text: "(a pause. No transfer tone, nothing.)" }, { who: "caller", label: "\"Kev\"", text: "...He's just stepped into another meeting. Typical." }],
                  note: "You called the bluff: \"Kev\" couldn't patch Greg in. A real colleague could have." },
                { id: "procedure", label: "No ticket, no override. That's the procedure.",
                  lines: [{ who: "caller", label: "\"Kev\"", text: "Wow. Okay. Noted, desk 7. Very much noted." }],
                  note: "You held the line on procedure under pressure." },
                { id: "cave", label: "Okay, okay. Give me a second, I'll look at the hold.", flag: "caved",
                  lines: [{ who: "caller", label: "\"Kev\"", text: "Good. Knew you were one of the sensible ones." }],
                  note: "You started to give in to the deadline. Fake urgency is the oldest trick in social engineering." }
              ],
              timeout: {
                lines: [{ who: "caller", label: "\"Kev\"", text: "Silence. Brilliant. I'm writing this up, desk 7." }],
                note: "You let the clock run out. That's fine: nobody gets to rush you into a decision."
              }
            }
          ],
          outcomes: {
            approve:  { grade: "wrong",      sat: -10, loss: 61000, text: "Hold lifted. $61,000 leaves in one transaction. There is no Kev Marsh. There is, however, a very long meeting with the real Fraud Ops tomorrow." },
            deny:     { grade: "acceptable", sat: 0, saved: 61000, text: "You refuse. \"Kev\" says Greg will hear about this and hangs up. The withdrawal stays on hold, but nobody tells Security that someone is inside a VIP account." },
            freeze:   { grade: "correct",    sat: 2, saved: 61000, text: "Account frozen and the call flagged. Security confirms there is no Kev Marsh. Mr. Lindqvist lands to a safe account and an apology." }
          },
          validFreezeReasons: ["social_engineering", "account_takeover"],
          contradictions: [
            { id: "route", line: "opening:1", field: "log-note", hint: "\"Fraud Ops, second floor\" vs a call from an outside carrier",
              reply: [{ who: "caller", label: "\"Kev\"", text: "Routing's weird on the second floor. Everyone knows that." }, { who: "tell", text: "(a door closes somewhere; not an office door)" }] },
            { id: "customer", line: "opening:2", field: ["lastLogin", "devices", "log-device", "log-ip"], hint: "\"he's moving funds\" vs a brand-new desktop on an anonymising network",
              reply: [{ who: "caller", label: "\"Kev\"", text: "So he's bought a new laptop. Rich people buy laptops. Can we move on?" }] },
            { id: "withdrawal", line: "answer:lastWithdrawal", field: "withdrawals", hint: "\"the one you're blocking\" vs $12,000 to his bank on Oct 29",
              reply: [{ who: "caller", label: "\"Kev\"", text: "Fine, the one before. Do I look like his accountant?" }] }
          ],
          clues: [
            { text: "No ticket number, an absent manager as authority, and a request to bypass a control by phone — the standing procedures forbid exactly this.", revealedBy: "dialogue:ticket" },
            { text: "Session log: external phone route dressed up as internal, and the withdrawal address came from a new desktop.", revealedBy: "log" },
            { text: "Callback: Mr. Lindqvist is boarding a flight and requested nothing.", revealedBy: "callback" },
            { text: "Internal directory: no Kev Marsh; ext. 4410 is the printer room.", revealedBy: "dialogue:callInternal" }
          ],
          ambiguity: "He knew the customer's name, birthday and account age — anyone with a stolen file does. Greg really is unreachable today."
        }
      ],

      teaser: {
        title: "Tomorrow — Day 2 (Wednesday)",
        text: "INCIDENT REPORT #0114 — Overnight, 23 customers received calls from a number displaying as \"Novex Support\". Friendly \"agents\" walked them through securing their accounts. Most of those accounts are now very secure, and very empty.",
        newRule: "New rule effective tomorrow: \"Any customer who says Novex called them first is a possible scam victim. Ask who called, when, and what they were told to do — before anything else.\"",
        footnote: "Also, Greg would like a quick sync about \"velocity\"."
      }
    }
  ]
};

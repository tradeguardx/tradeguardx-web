/* The FAQ, as the page shows it. The same list feeds the FAQPage JSON-LD, so
   the two cannot drift. Plain text only: it is escaped into the HTML. */
export const MT_FAQ = [
  {
    q: 'Does MetaTrader have a daily loss limit?',
    a: 'No. MT4 and MT5 protect one trade at a time with stop-loss and take-profit. There is nothing built in that closes everything once the day has gone wrong and keeps you out until tomorrow. That gap is what TradeGuardX fills.',
  },
  {
    q: 'How is this different from a daily-loss Expert Advisor?',
    a: 'An Expert Advisor only runs while that one terminal is open, and only sees what happens in it. Close the laptop or trade from your phone and it sees nothing. TradeGuardX watches the account at your broker, so a trade from the desktop terminal, the phone app or the web terminal is caught the same way, with nothing installed on your computer.',
  },
  {
    q: 'Which brokers does it work with?',
    a: 'Any broker that offers MetaTrader 4 or MetaTrader 5, for a personal brokerage account, live or demo. You pick your broker’s server from a list when you connect.',
  },
  {
    q: 'Does it cover trades from the MetaTrader phone app?',
    a: 'Yes. We watch the account at your broker, not one app, so a trade from the phone app is seen and handled exactly like one from the desktop or web terminal. Your own terminal can be closed.',
  },
  {
    q: 'Can it stop an order from being placed?',
    a: 'No. No broker gives an outside service a switch that turns trading off on your account, so nobody can honestly promise that. What we do is close a position as soon as it opens during a lock, then confirm you are flat. In our own tests on an MT5 account, positions opened during a lock were closed within about a second.',
  },
  {
    q: 'Why do you need my trading password, not the investor password?',
    a: 'Because the investor password is read-only: it can never close a trade, so a kill switch on it would be a promise we could not keep. We refuse it. The trading password can open and close trades, but it cannot withdraw money.',
  },
  {
    q: 'Is my password safe?',
    a: 'You type it on our connection partner’s secure page (MetaApi), shown inside TradeGuardX, so it never passes through us and we never store it. A MetaTrader trading password cannot withdraw: withdrawals happen in your broker’s client area, behind a different login we never ask for.',
  },
  {
    q: 'How much does it cost?',
    a: `Each MetaTrader account has its own plan, monthly, quarterly or yearly. The price and the currency you pay in depend on your country, and any sales tax or VAT your country charges is shown at checkout. To try it first, start the free trial: your first MetaTrader account is covered for a day, with no card and nothing to cancel.`,
  },
];

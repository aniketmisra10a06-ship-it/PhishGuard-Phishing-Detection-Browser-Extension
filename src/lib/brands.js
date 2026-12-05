// Brands that attackers most often impersonate.
//
//   name      Display name (also matched in page titles / headings)
//   labels    Second-level labels that identify the brand ("paypal" in paypal.com).
//             Labels shorter than 4 characters are ignored (too many false positives).
//   domains   Registrable domains that legitimately belong to the brand.
//   common    true when the brand name is also an everyday word (apple, slack, chase...).
//             Fuzzy matches on those get a lower weight to avoid flagging real sites
//             such as apply.com or stack.com.
//
// Users can add their own protected domains in the options page.

const tlds = (label, suffixes) => suffixes.map((s) => `${label}.${s}`);

const AMAZON_TLDS = ['com', 'co.uk', 'de', 'fr', 'it', 'es', 'in', 'ca', 'com.au', 'co.jp', 'com.br', 'com.mx', 'nl', 'se', 'pl', 'sg', 'ae', 'sa', 'com.tr', 'eg'];
const GOOGLE_TLDS = ['com', 'co.uk', 'de', 'fr', 'it', 'es', 'co.in', 'ca', 'com.au', 'co.jp', 'com.br', 'com.mx', 'nl', 'pl', 'ru', 'com.tr', 'co.kr'];
const EBAY_TLDS = ['com', 'co.uk', 'de', 'fr', 'it', 'es', 'ca', 'com.au', 'in', 'nl', 'pl'];

export const BRANDS = [
  // Big tech / identity providers
  { name: 'Google', labels: ['google', 'gmail'], domains: [...tlds('google', GOOGLE_TLDS), 'gmail.com', 'youtube.com', 'youtu.be', 'gstatic.com', 'googleusercontent.com', 'googleapis.com', 'goo.gl', 'withgoogle.com', 'blogspot.com'] },
  { name: 'Microsoft', labels: ['microsoft', 'office365', 'microsoftonline', 'outlook'], domains: ['microsoft.com', 'live.com', 'office.com', 'office365.com', 'outlook.com', 'microsoftonline.com', 'windows.com', 'azure.com', 'bing.com', 'skype.com', 'xbox.com', 'msn.com', 'sharepoint.com', 'onedrive.com', 'live.net', 'msftconnecttest.com', 'windows.net', 'azureedge.net'] },
  { name: 'Apple', labels: ['apple', 'icloud'], domains: ['apple.com', 'icloud.com', 'me.com', 'mzstatic.com', 'cdn-apple.com'], common: true },
  { name: 'Amazon', labels: ['amazon'], domains: [...tlds('amazon', AMAZON_TLDS), 'amazonaws.com', 'amazon-adsystem.com', 'media-amazon.com', 'primevideo.com', 'audible.com', 'aboutamazon.com'] },
  { name: 'Meta', labels: ['facebook', 'instagram', 'whatsapp', 'messenger'], domains: ['facebook.com', 'fb.com', 'fb.me', 'fbcdn.net', 'messenger.com', 'meta.com', 'instagram.com', 'whatsapp.com', 'whatsapp.net', 'oculus.com'] },
  { name: 'X (Twitter)', labels: ['twitter'], domains: ['twitter.com', 'x.com', 't.co', 'twimg.com'] },
  { name: 'LinkedIn', labels: ['linkedin'], domains: ['linkedin.com', 'lnkd.in', 'licdn.com'] },
  { name: 'Netflix', labels: ['netflix'], domains: ['netflix.com', 'nflxext.com', 'nflximg.net', 'nflxvideo.net'] },
  { name: 'Spotify', labels: ['spotify'], domains: ['spotify.com', 'scdn.co'] },
  { name: 'Dropbox', labels: ['dropbox'], domains: ['dropbox.com', 'dropboxusercontent.com', 'dropboxstatic.com'] },
  { name: 'Adobe', labels: ['adobe'], domains: ['adobe.com', 'adobelogin.com', 'adobe.io', 'typekit.net', 'behance.net'] },
  { name: 'DocuSign', labels: ['docusign'], domains: ['docusign.com', 'docusign.net'] },
  { name: 'Zoom', labels: ['zoom'], domains: ['zoom.us', 'zoom.com', 'zoomgov.com'], common: true },
  { name: 'Slack', labels: ['slack'], domains: ['slack.com', 'slack-edge.com', 'slack-redir.net'], common: true },
  { name: 'GitHub', labels: ['github'], domains: ['github.com', 'githubusercontent.com', 'githubassets.com', 'githubapp.com'] },
  { name: 'GitLab', labels: ['gitlab'], domains: ['gitlab.com'] },
  { name: 'Discord', labels: ['discord'], domains: ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net'] },
  { name: 'Telegram', labels: ['telegram'], domains: ['telegram.org', 'telegram.me', 't.me'] },
  { name: 'TikTok', labels: ['tiktok'], domains: ['tiktok.com', 'tiktokcdn.com', 'tiktokv.com'] },
  { name: 'Reddit', labels: ['reddit'], domains: ['reddit.com', 'redd.it', 'redditstatic.com', 'redditmedia.com'] },
  { name: 'Yahoo', labels: ['yahoo'], domains: ['yahoo.com', 'yahoo.co.jp', 'yimg.com', 'ymail.com'] },
  { name: 'Steam', labels: ['steampowered', 'steamcommunity'], domains: ['steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'valvesoftware.com'], common: true },
  { name: 'Cloudflare', labels: ['cloudflare'], domains: ['cloudflare.com', 'workers.dev', 'pages.dev'] },
  { name: 'WeTransfer', labels: ['wetransfer'], domains: ['wetransfer.com', 'we.tl'] },
  { name: 'Shopify', labels: ['shopify'], domains: ['shopify.com', 'myshopify.com'] },
  { name: 'GoDaddy', labels: ['godaddy'], domains: ['godaddy.com', 'secureserver.net'] },
  { name: 'Namecheap', labels: ['namecheap'], domains: ['namecheap.com'] },

  // Payments, banks, crypto
  { name: 'PayPal', labels: ['paypal'], domains: ['paypal.com', 'paypal.me', 'paypalobjects.com', 'paypal-community.com'] },
  { name: 'Stripe', labels: ['stripe'], domains: ['stripe.com', 'stripe.network'], common: true },
  { name: 'Visa', labels: ['visa'], domains: ['visa.com'], common: true },
  { name: 'Mastercard', labels: ['mastercard'], domains: ['mastercard.com'] },
  { name: 'American Express', labels: ['americanexpress'], domains: ['americanexpress.com', 'aexp.com'] },
  { name: 'Wells Fargo', labels: ['wellsfargo'], domains: ['wellsfargo.com'] },
  { name: 'Bank of America', labels: ['bankofamerica'], domains: ['bankofamerica.com'] },
  { name: 'Chase', labels: ['chase'], domains: ['chase.com', 'jpmorgan.com', 'jpmorganchase.com'], common: true },
  { name: 'Citibank', labels: ['citibank'], domains: ['citi.com', 'citibank.com', 'citigroup.com'] },
  { name: 'Capital One', labels: ['capitalone'], domains: ['capitalone.com'] },
  { name: 'HSBC', labels: ['hsbc'], domains: ['hsbc.com', 'hsbc.co.uk', 'hsbc.co.in'] },
  { name: 'Barclays', labels: ['barclays'], domains: ['barclays.com', 'barclays.co.uk'] },
  { name: 'Santander', labels: ['santander'], domains: ['santander.com', 'santander.co.uk'] },
  { name: 'Coinbase', labels: ['coinbase'], domains: ['coinbase.com'] },
  { name: 'Binance', labels: ['binance'], domains: ['binance.com', 'binance.us'] },
  { name: 'Kraken', labels: ['kraken'], domains: ['kraken.com'], common: true },
  { name: 'MetaMask', labels: ['metamask'], domains: ['metamask.io'] },
  { name: 'Blockchain.com', labels: ['blockchain'], domains: ['blockchain.com', 'blockchain.info'], common: true },
  { name: 'Ledger', labels: ['ledger'], domains: ['ledger.com'], common: true },

  // India
  { name: 'State Bank of India', labels: ['onlinesbi'], domains: ['onlinesbi.sbi', 'onlinesbi.com', 'sbi.co.in', 'sbicard.com'] },
  { name: 'HDFC Bank', labels: ['hdfcbank'], domains: ['hdfcbank.com'] },
  { name: 'ICICI Bank', labels: ['icicibank'], domains: ['icicibank.com'] },
  { name: 'Axis Bank', labels: ['axisbank'], domains: ['axisbank.com'] },
  { name: 'Paytm', labels: ['paytm'], domains: ['paytm.com', 'paytmbank.com'] },
  { name: 'PhonePe', labels: ['phonepe'], domains: ['phonepe.com'] },
  { name: 'Flipkart', labels: ['flipkart'], domains: ['flipkart.com'] },
  { name: 'IRCTC', labels: ['irctc'], domains: ['irctc.co.in'] },

  // Shipping / retail / telecom / government
  { name: 'DHL', labels: ['dhl'], domains: ['dhl.com', 'dhl.de'] },
  { name: 'FedEx', labels: ['fedex'], domains: ['fedex.com'] },
  { name: 'UPS', labels: ['ups'], domains: ['ups.com'] },
  { name: 'USPS', labels: ['usps'], domains: ['usps.com'] },
  { name: 'Walmart', labels: ['walmart'], domains: ['walmart.com', 'walmartimages.com'] },
  { name: 'eBay', labels: ['ebay'], domains: [...tlds('ebay', EBAY_TLDS), 'ebaystatic.com', 'ebayimg.com'] },
  { name: 'AT&T', labels: ['att'], domains: ['att.com'] },
  { name: 'Verizon', labels: ['verizon'], domains: ['verizon.com', 'verizonwireless.com'] },
  { name: 'IRS', labels: ['irs'], domains: ['irs.gov'] },
];

/**
 * Real domains that happen to look like a brand but are unrelated. Without this list
 * a fuzzy matcher would flag them.
 */
export const KNOWN_SAFE_LOOKALIKES = new Set([
  'paypay.ne.jp', 'paypay.com', 'applepie.com', 'apply.com', 'chasen.com', 'stack.com', 'stackoverflow.com',
  'zoomin.com', 'steamed.com', 'redditor.com', 'visage.com', 'spotifycharts.com',
]);

/** Well-known link wrappers that legitimately redirect to arbitrary sites. */
export const KNOWN_REDIRECTORS = [
  't.co', 'youtu.be', 'lnkd.in', 'l.facebook.com', 'lm.facebook.com', 'l.instagram.com',
  'out.reddit.com', 'slack-redir.net', 'href.li', 'we.tl', 'goo.gl',
  'google.com/url', 'www.google.com/url', 'bing.com/ck', 'www.bing.com/ck',
  'linkedin.com/safety/go', 'www.linkedin.com/safety/go',
];

/** Public URL shorteners — not malicious by themselves, but they hide the destination. */
export const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly', 'cutt.ly', 'shorturl.at',
  't.ly', 'rb.gy', 'tiny.cc', 'bl.ink', 'v.gd', 'qr.ae', 'clck.ru', 's.id', 'lnk.to', 'soo.gd',
]);

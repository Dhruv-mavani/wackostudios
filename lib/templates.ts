/**
 * Website packages shown on /templates and summarised in the teaser under the Services section.
 * Each site is a real, finished website shown live (embedded) on the page. Add more to a tier's `sites` list and they appear too.
 * To change a price or a feature, edit it here and both places follow.
 */
export type Site = {
  name: string;
  niche: string;
  note: string;
  url: string;
};

export type Tier = {
  id: "starter" | "growth" | "custom";
  name: string;
  price: string;
  from?: boolean;
  tag: string;
  forWho: string;
  features: string[];
  extras: string[];
  sites: Site[];
};

export const TIERS: Tier[] = [
  {
    id: "starter",
    name: "Starter",
    price: "₹5,000",
    tag: "A clean, simple website",
    forWho: "Local businesses, freelancers and new brands that need a proper website online fast.",
    features: [
      "4 to 5 pages (Home, About, Services, Gallery, Contact)",
      "Designed from a ready template in your logo and colours",
      "Works on phones, tablets and computers",
      "Contact form that lands in your inbox",
      "WhatsApp chat button and click-to-call",
      "Google Maps and your social links",
      "Basic SEO: page titles, descriptions, sitemap",
      "Set live on your domain",
    ],
    extras: [],
    sites: [
      { name: "BMG Exports", niche: "Lab-grown diamond exporter", note: "A clean brand site with an interactive 3D diamond, the collection, FAQ and an enquiry button.", url: "https://bmgexports.vercel.app/" },
    ],
  },
  {
    id: "growth",
    name: "Growth",
    price: "₹15,000",
    tag: "A good looking, animated website with features",
    forWho: "Brands that want to look premium and turn visitors into enquiries and bookings.",
    features: [
      "Everything in Starter",
      "Custom UI design made for your brand, not a plain template",
      "Smooth animations, scroll effects and page transitions",
      "Up to 10 pages",
      "Enquiry or booking form with email alerts to you",
      "Photo and video galleries, reels and Instagram embeds",
      "Google Analytics set up, faster loading and stronger SEO",
      "Blog or updates page",
    ],
    extras: ["Small content updates after launch, on request"],
    sites: [
      { name: "Villa 48", niche: "Farmhouse stays near Surat", note: "A scroll story from morning to night, a check-dates form and three languages (English, Hinglish, Gujarati).", url: "https://villa48.vercel.app/" },
    ],
  },
  {
    id: "custom",
    name: "Custom",
    price: "₹25,000",
    from: true,
    tag: "Whatever you need, priced by what it does",
    forWho: "Businesses that need more than a website: shops, platforms, portals and tools.",
    features: [
      "Everything in Growth",
      "Online store with product pages, cart and payments",
      "Logins, user accounts and dashboards",
      "Booking systems with calendar and reminders",
      "Admin panel so you can manage content yourself",
      "Integrations: WhatsApp, CRM, Google Sheets, payment gateways",
      "AI chatbot, automations and custom 3D or interactive pieces",
      "Unlimited pages and a build planned around your goals",
    ],
    extras: ["Final price depends on the features you choose. We scope it on a call and quote before we start."],
    sites: [
      { name: "Krunch it", niche: "Food brand with an online shop", note: "A product-led site with four flavours, a cart, delivery details and stockists.", url: "https://krunchit.vercel.app/" },
    ],
  },
];

/* ============================================================
   OppIQ — seed data for the Corporate & Investment Banking
   Opportunity Intelligence pipeline engine.
   This file holds only the initial seed. All mutation happens
   against the single in-memory `state` object owned by script.js.
   ============================================================ */

const SECTORS = [
  "Healthcare",
  "Industrials",
  "TMT",
  "FIG",
  "Real Estate",
  "Consumer & Retail",
  "Energy Transition / Infrastructure",
  "Financial Sponsors"
];

const PRODUCTS = ["Corporate Banking", "Investment Banking", "Global Markets", "Leveraged Finance"];

const STAGES = ["Identified", "In Discussion", "Proposal Sent", "Progressing to Mandate"];

const STAGE_THRESHOLDS = {
  "Identified": 14,
  "In Discussion": 21,
  "Proposal Sent": 30,
  "Progressing to Mandate": 45
};

const CONFIDENCE_PROBABILITY = { High: 0.70, Medium: 0.40, Low: 0.15 };

// Reference "today" the whole app ages against, so reloads stay deterministic.
const TODAY = new Date(2026, 6, 15);

const CURRENT_USER = {
  id: "rm-arjun",
  name: "James Whitfield",
  initials: "JW",
  role: "Senior Relationship Manager & Team Lead"
};

const TEAM = [
  CURRENT_USER,
  { id: "rm-meera", name: "Meera Iyer", initials: "MI", role: "Relationship Manager" },
  { id: "rm-devraj", name: "Devraj Singh", initials: "DS", role: "Relationship Manager" },
  { id: "rm-sophie", name: "Sophie Chen", initials: "SC", role: "Relationship Manager" }
];

/* Pipeline clients. Each is a real, publicly known organisation — the same
   set cited on the Reference Sources page — used here to power illustrative
   coverage scenarios. Opportunity content is grounded only in each client's
   single published fact (see REFERENCE_CLIENTS); no transaction, deal value,
   or confidential detail is invented. Figures shown are indicative, rounded
   estimates for illustrating the workflow, not disclosed client figures. */
const CLIENTS = [
  { id: "cl-puregym", name: "PureGym", sector: "Consumer & Retail", rm: "rm-arjun", tenureYears: 4 },
  { id: "cl-mechatherm", name: "Mechatherm", sector: "Industrials", rm: "rm-arjun", tenureYears: 6 },
  { id: "cl-mutualenergy", name: "Mutual Energy", sector: "Energy Transition / Infrastructure", rm: "rm-arjun", tenureYears: 3 },
  { id: "cl-nfumutual", name: "NFU Mutual", sector: "FIG", rm: "rm-arjun", tenureYears: 5 },
  { id: "cl-titaneurope", name: "Titan Europe", sector: "Industrials", rm: "rm-meera", tenureYears: 1 },
  { id: "cl-brora", name: "Brora", sector: "Consumer & Retail", rm: "rm-devraj", tenureYears: 2 },
  { id: "cl-bluestone", name: "Bluestone National Park Resort", sector: "Real Estate", rm: "rm-sophie", tenureYears: 3 },
  { id: "cl-whisperingsmith", name: "Whispering Smith", sector: "Consumer & Retail", rm: "rm-arjun", tenureYears: 2 },
  { id: "cl-asta", name: "Asta", sector: "FIG", rm: "rm-meera", tenureYears: 3 },
  { id: "cl-camdengroup", name: "Camden Group", sector: "Industrials", rm: "rm-devraj", tenureYears: 2 },
  { id: "cl-gmmarketing", name: "GM Marketing", sector: "TMT", rm: "rm-sophie", tenureYears: 1 },
  { id: "cl-stonegate", name: "Stonegate", sector: "Consumer & Retail", rm: "rm-meera", tenureYears: 4 }
];

function clientByName(name) { return CLIENTS.find(c => c.name === name); }
function rmName(id) { const r = TEAM.find(t => t.id === id); return r ? r.name : id; }

function assignmentRationale(rmId, clientName) {
  const client = clientByName(clientName);
  const years = client ? client.tenureYears : 1;
  return `Assigned to ${rmName(rmId)} — existing relationship owner, ${years} year${years === 1 ? "" : "s"} tenure`;
}

function iso(daysAgo) {
  const d = new Date(TODAY);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/* ---------------- Opportunities seed ---------------- */
/* 18 opportunities across the 7 clients dGTL Core treats as strategic
   relationships this cycle. Each opportunityType and signalSummary is
   derived only from that client's published fact (see REFERENCE_CLIENTS) —
   a banking angle applied to a known fact, never a new invented event.
   Values are indicative, rounded estimates for illustrating the workflow. */
const OPPORTUNITIES_SEED = [
  {
    id: "OPP-1001",
    clientName: "PureGym",
    sector: "Consumer & Retail",
    product: "Corporate Banking",
    opportunityType: "Growth financing facility",
    signalSummary: "PureGym's continued business growth points to a growth financing facility to support estate expansion.",
    stage: "Proposal Sent",
    value: 8000000,
    confidence: "Medium",
    daysSinceAction: 9,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(19),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(1)
  },
  {
    id: "OPP-1002",
    clientName: "PureGym",
    sector: "Consumer & Retail",
    product: "Corporate Banking",
    opportunityType: "Working capital facility review",
    signalSummary: "Ongoing business growth is placing pressure on working capital — a facility review is timely.",
    stage: "In Discussion",
    value: 4000000,
    confidence: "Medium",
    daysSinceAction: 22,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "financial disclosures",
    provenance: "Source: Agent-surfaced — matched from a financial disclosures signal",
    createdDate: iso(35),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(4)
  },
  {
    id: "OPP-1003",
    clientName: "PureGym",
    sector: "Consumer & Retail",
    product: "Global Markets",
    opportunityType: "Treasury and payments consolidation",
    signalSummary: "Growing multi-site operations suggest an opportunity to consolidate treasury and payments.",
    stage: "Identified",
    value: 2000000,
    confidence: "Low",
    daysSinceAction: 3,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(3),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(3)
  },
  {
    id: "OPP-1004",
    clientName: "Mechatherm",
    sector: "Industrials",
    product: "Leveraged Finance",
    opportunityType: "Export finance bond facility renewal",
    signalSummary: "Mechatherm's use of a UK Export Finance Bond Support Scheme signals an active export finance relationship worth deepening.",
    stage: "Progressing to Mandate",
    value: 6000000,
    confidence: "High",
    daysSinceAction: 10,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "financial disclosures",
    provenance: "Source: Agent-surfaced — matched from a financial disclosures signal",
    createdDate: iso(50),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-1005",
    clientName: "Mechatherm",
    sector: "Industrials",
    product: "Corporate Banking",
    opportunityType: "Trade finance facility",
    signalSummary: "Export-oriented contracts suggest additional trade finance capacity may be needed.",
    stage: "In Discussion",
    value: 3000000,
    confidence: "Medium",
    daysSinceAction: 8,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(20),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-1006",
    clientName: "Mechatherm",
    sector: "Industrials",
    product: "Global Markets",
    opportunityType: "FX risk management review",
    signalSummary: "Overseas contract receipts point to an FX risk management conversation.",
    stage: "Identified",
    value: 1500000,
    confidence: "Medium",
    daysSinceAction: 40,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(112),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(40)
  },
  {
    id: "OPP-1007",
    clientName: "Mutual Energy",
    sector: "Energy Transition / Infrastructure",
    product: "Investment Banking",
    opportunityType: "Infrastructure financing advisory",
    signalSummary: "Mutual Energy's navigation of the evolving energy sector points to an infrastructure financing advisory opportunity.",
    stage: "Proposal Sent",
    value: 10000000,
    confidence: "High",
    daysSinceAction: 14,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(27),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(3)
  },
  {
    id: "OPP-1008",
    clientName: "Mutual Energy",
    sector: "Energy Transition / Infrastructure",
    product: "Corporate Banking",
    opportunityType: "Working capital facility review",
    signalSummary: "Sector volatility supports a working capital facility review.",
    stage: "In Discussion",
    value: 3000000,
    confidence: "Medium",
    daysSinceAction: 6,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "financial disclosures",
    provenance: "Source: Agent-surfaced — matched from a financial disclosures signal",
    createdDate: iso(15),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-1009",
    clientName: "Mutual Energy",
    sector: "Energy Transition / Infrastructure",
    product: "Leveraged Finance",
    opportunityType: "Sustainability-linked financing",
    signalSummary: "Energy sector transition themes support a sustainability-linked financing conversation.",
    stage: "Identified",
    value: 2000000,
    confidence: "Medium",
    daysSinceAction: 4,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(4),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(4)
  },
  {
    id: "OPP-1010",
    clientName: "NFU Mutual",
    sector: "FIG",
    product: "Investment Banking",
    opportunityType: "Treasury technology and payments advisory",
    signalSummary: "NFU Mutual's digital transformation programme opens a treasury technology and payments modernisation conversation.",
    stage: "In Discussion",
    value: 5000000,
    confidence: "Medium",
    daysSinceAction: 11,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(22),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(3)
  },
  {
    id: "OPP-1011",
    clientName: "NFU Mutual",
    sector: "FIG",
    product: "Corporate Banking",
    opportunityType: "Operational banking facility",
    signalSummary: "The digital transformation programme may extend to operational banking needs.",
    stage: "Identified",
    value: 1000000,
    confidence: "Low",
    daysSinceAction: 5,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "financial disclosures",
    provenance: "Source: Agent-surfaced — matched from a financial disclosures signal",
    createdDate: iso(5),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(5)
  },
  {
    id: "OPP-1012",
    clientName: "NFU Mutual",
    sector: "FIG",
    product: "Global Markets",
    opportunityType: "Liquidity management review",
    signalSummary: "Digital transformation programmes often coincide with a liquidity management review.",
    stage: "Progressing to Mandate",
    value: 4000000,
    confidence: "High",
    daysSinceAction: 18,
    rm: "rm-arjun",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(60),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-2001",
    clientName: "Titan Europe",
    sector: "Industrials",
    product: "Corporate Banking",
    opportunityType: "Full banking relationship onboarding",
    signalSummary: "Titan Europe recently switched its banking relationship — a clear opening to establish a full banking relationship.",
    stage: "Proposal Sent",
    value: 3000000,
    confidence: "High",
    daysSinceAction: 7,
    rm: "rm-meera",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(18),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(1)
  },
  {
    id: "OPP-2002",
    clientName: "Titan Europe",
    sector: "Industrials",
    product: "Leveraged Finance",
    opportunityType: "Trade finance facility",
    signalSummary: "Cross-border component supply suggests a trade finance facility conversation.",
    stage: "In Discussion",
    value: 2000000,
    confidence: "Medium",
    daysSinceAction: 12,
    rm: "rm-meera",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(25),
    escalated: true,
    escalationNote: "Client has gone quiet since the onboarding call — escalating for senior sponsorship.",
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(3)
  },
  {
    id: "OPP-2003",
    clientName: "Brora",
    sector: "Consumer & Retail",
    product: "Corporate Banking",
    opportunityType: "Growth financing",
    signalSummary: "Brora's ambitious expansion strategy points to a growth financing conversation.",
    stage: "In Discussion",
    value: 2500000,
    confidence: "Medium",
    daysSinceAction: 9,
    rm: "rm-devraj",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(20),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-2004",
    clientName: "Brora",
    sector: "Consumer & Retail",
    product: "Leveraged Finance",
    opportunityType: "International trade finance facility",
    signalSummary: "Expansion into new markets supports an international trade finance facility.",
    stage: "Identified",
    value: 1500000,
    confidence: "Medium",
    daysSinceAction: 5,
    rm: "rm-devraj",
    source: "agent",
    sourceCategory: "industry trends",
    provenance: "Source: Agent-surfaced — matched from an industry trends signal",
    createdDate: iso(5),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(5)
  },
  {
    id: "OPP-2005",
    clientName: "Bluestone National Park Resort",
    sector: "Real Estate",
    product: "Leveraged Finance",
    opportunityType: "Sustainability-linked facility",
    signalSummary: "Bluestone National Park Resort's sustainability initiatives support a sustainability-linked facility conversation.",
    stage: "Proposal Sent",
    value: 4000000,
    confidence: "High",
    daysSinceAction: 8,
    rm: "rm-sophie",
    source: "agent",
    sourceCategory: "company announcements",
    provenance: "Source: Agent-surfaced — matched from a company announcements signal",
    createdDate: iso(19),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(2)
  },
  {
    id: "OPP-2006",
    clientName: "Bluestone National Park Resort",
    sector: "Real Estate",
    product: "Corporate Banking",
    opportunityType: "Working capital facility",
    signalSummary: "Seasonal resort operations point to a working capital facility review.",
    stage: "Identified",
    value: 1000000,
    confidence: "Medium",
    daysSinceAction: 3,
    rm: "rm-sophie",
    source: "agent",
    sourceCategory: "financial disclosures",
    provenance: "Source: Agent-surfaced — matched from a financial disclosures signal",
    createdDate: iso(3),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: iso(3)
  }
];

/* ---------------- Fetch Opportunities — dGTL Core agent workflow ---------------- */
/* "AI recommends, Relationship Managers decide." Fetch Opportunities never
   writes to the pipeline directly. It surfaces PENDING_OPPORTUNITIES below in
   a review workspace; an opportunity only becomes part of state.opportunities
   (the active, opportunity-centric Pipeline) when the RM clicks "Add to
   Pipeline" in script.js. Client/sector/RM are looked up live from CLIENTS —
   never duplicated here. */
const FETCH_STEPS = [
  "Monitoring M&A Intelligence",
  "Monitoring Company Announcements",
  "Tracking Industry Trends",
  "Analysing Financial Filings",
  "Monitoring PE Investments",
  "Identifying Sustainability Initiatives",
  "Detecting Capital Events",
  "Detecting International Expansion"
];

/* Connection cards shown while dGTL Core works — one per monitored
   intelligence category. sourceCategory matches PENDING_OPPORTUNITIES so
   the card can report a live "Found N" count as each one connects. */
const FETCH_CONNECTIONS = [
  { category: "M&A", name: "M&A Signal Monitor", sourceCategory: "m&a" },
  { category: "Company Announcements", name: "Company Announcements Feed", sourceCategory: "company announcements" },
  { category: "Industry Trends", name: "Industry Trend Radar", sourceCategory: "industry trends" },
  { category: "Financial Filings", name: "Financial Filings Tracker", sourceCategory: "financial disclosures" },
  { category: "PE Investments", name: "PE Deal Monitor", sourceCategory: "pe investments" },
  { category: "Sustainability", name: "Sustainability Disclosure Feed", sourceCategory: "sustainability" },
  { category: "Capital Events", name: "Capital Markets Monitor", sourceCategory: "capital events" },
  { category: "International Expansion", name: "Trade & Expansion Radar", sourceCategory: "international expansion" }
];

const FETCH_SUMMARY_HEADLINE = "18 Opportunities identified across 12 corporate clients";

const PENDING_OPPORTUNITIES = [
  { id: "PEND-01", clientName: "PureGym", opportunityType: "Multi-site treasury cash pooling", product: "Global Markets", value: 2000000, confidence: "Medium", sourceCategory: "industry trends", businessContext: "Continued multi-site business growth.", summary: "Consolidating cash pooling across sites could unlock working capital efficiency.", whyIdentified: "Industry trend tracking flags multi-site retail groups adopting cash pooling structures." },
  { id: "PEND-02", clientName: "PureGym", opportunityType: "Sustainability-linked fit-out financing", product: "Leveraged Finance", value: 5000000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "Business growth reported.", summary: "New site fit-outs may suit a sustainability-linked financing structure.", whyIdentified: "Company announcements on expansion align with sustainability-linked facility demand in the sector." },
  { id: "PEND-03", clientName: "Mechatherm", opportunityType: "Overseas contract advance payment guarantee", product: "Corporate Banking", value: 2000000, confidence: "Medium", sourceCategory: "financial disclosures", businessContext: "Active use of a UK Export Finance Bond Support Scheme.", summary: "Advance payment guarantees often accompany export contracts.", whyIdentified: "Financial disclosures tracking flags guarantee instruments commonly paired with export finance bonds." },
  { id: "PEND-04", clientName: "Mechatherm", opportunityType: "Capital equipment refinancing", product: "Leveraged Finance", value: 4000000, confidence: "Low", sourceCategory: "industry trends", businessContext: "Industrial equipment manufacturer.", summary: "Ageing capital equipment may be a refinancing candidate.", whyIdentified: "Industry trend signal on industrial capex cycles." },
  { id: "PEND-05", clientName: "Mutual Energy", opportunityType: "Renewables project bond advisory", product: "Investment Banking", value: 8000000, confidence: "Medium", sourceCategory: "industry trends", businessContext: "Navigating the evolving energy sector.", summary: "Bond issuance advisory could support renewables project financing.", whyIdentified: "Industry trend tracking on energy transition financing structures." },
  { id: "PEND-06", clientName: "Mutual Energy", opportunityType: "Operational FX hedging", product: "Global Markets", value: 1500000, confidence: "Low", sourceCategory: "financial disclosures", businessContext: "Energy sector volatility.", summary: "Commodity-linked FX exposure may warrant a hedging review.", whyIdentified: "Financial disclosures signal exposure consistent with sector volatility." },
  { id: "PEND-07", clientName: "NFU Mutual", opportunityType: "Digital claims payments platform banking", product: "Corporate Banking", value: 2000000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "Digital transformation programme under way.", summary: "A modernised claims payments platform may need new transactional banking rails.", whyIdentified: "Company announcements on digital transformation point to payments infrastructure needs." },
  { id: "PEND-08", clientName: "NFU Mutual", opportunityType: "Capital markets solvency financing advisory", product: "Investment Banking", value: 6000000, confidence: "High", sourceCategory: "financial disclosures", businessContext: "Insurance mutual with regulatory capital needs.", summary: "Solvency capital instruments are a common advisory opportunity for insurers.", whyIdentified: "Financial disclosures tracking on insurer capital positions." },
  { id: "PEND-09", clientName: "Titan Europe", opportunityType: "Supply chain finance programme", product: "Corporate Banking", value: 3000000, confidence: "Medium", sourceCategory: "industry trends", businessContext: "Recently switched its banking relationship.", summary: "A supply chain finance programme could support supplier relationships during onboarding.", whyIdentified: "Industry trend tracking on industrial supply chain financing." },
  { id: "PEND-10", clientName: "Titan Europe", opportunityType: "Equipment leasing facility", product: "Leveraged Finance", value: 2500000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "Industrial components manufacturer.", summary: "Equipment leasing may complement the new banking relationship.", whyIdentified: "Company announcements on the switched relationship open a wider product conversation." },
  { id: "PEND-11", clientName: "Brora", opportunityType: "Retail store expansion financing", product: "Corporate Banking", value: 2000000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "Pursuing an ambitious expansion strategy.", summary: "New store openings may need dedicated expansion financing.", whyIdentified: "Company announcements on the expansion strategy." },
  { id: "PEND-12", clientName: "Brora", opportunityType: "E-commerce international payments", product: "Global Markets", value: 1000000, confidence: "Low", sourceCategory: "industry trends", businessContext: "UK cashmere brand with export potential.", summary: "International e-commerce growth often needs multi-currency payments support.", whyIdentified: "Industry trend signal on premium retail export growth." },
  { id: "PEND-13", clientName: "Bluestone National Park Resort", opportunityType: "Leisure asset refinancing", product: "Leveraged Finance", value: 3000000, confidence: "Medium", sourceCategory: "industry trends", businessContext: "Sustainability initiatives under way.", summary: "Leisure asset refinancing could fund further sustainability upgrades.", whyIdentified: "Industry trend tracking on sustainable leisure asset financing." },
  { id: "PEND-14", clientName: "Whispering Smith", opportunityType: "Far East supply chain trade facility", product: "Corporate Banking", value: 2000000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "International expansion and Far East imports.", summary: "A dedicated trade facility could support the Far East supply chain.", whyIdentified: "Company announcements on international expansion and imports." },
  { id: "PEND-15", clientName: "Asta", opportunityType: "Insurance-linked securities advisory", product: "Investment Banking", value: 3000000, confidence: "Low", sourceCategory: "industry trends", businessContext: "Innovating within the global insurance market.", summary: "Insurance-linked securities advisory could complement innovation initiatives.", whyIdentified: "Industry trend tracking on insurance market innovation." },
  { id: "PEND-16", clientName: "Camden Group", opportunityType: "Working capital facility", product: "Corporate Banking", value: 1500000, confidence: "Medium", sourceCategory: "company announcements", businessContext: "Reported business growth.", summary: "Business growth typically requires a working capital facility.", whyIdentified: "Company announcements on business growth." },
  { id: "PEND-17", clientName: "GM Marketing", opportunityType: "Brand growth working capital line", product: "Corporate Banking", value: 1000000, confidence: "Low", sourceCategory: "company announcements", businessContext: "Building the brand profile of retail products.", summary: "Marketing-led growth may need a flexible working capital line.", whyIdentified: "Company announcements on retail brand-building activity." },
  { id: "PEND-18", clientName: "Stonegate", opportunityType: "Multi-site treasury and FX", product: "Global Markets", value: 2000000, confidence: "Medium", sourceCategory: "financial disclosures", businessContext: "Business growth through a trusted relationship.", summary: "Multi-site hospitality operations often benefit from treasury and FX consolidation.", whyIdentified: "Financial disclosures tracking on hospitality sector growth." }
];

/* ---------------- Coverage Intelligence (dGTL Pulse) ---------------- */
/* Curated narrative content grounded only in each client's published fact —
   this is the intelligence layer: it never creates opportunities itself
   (that is dGTL Core's job, above), it only interprets existing data. */

/* Deliberately spans clients owned by every RM on the team, not just the
   logged-in user — so each recommendation resolves to either "Add to My
   Tasks" (you own the client) or "Assign to Relationship Manager" (someone
   else does), never one or the other by default. */
const COVERAGE_ATTENTION = [
  { clientName: "PureGym", sector: "Consumer & Retail", priority: "High", reason: "Business growth initiative identified", confidence: "High", nextAction: "Call this week to discuss growth financing and working capital." },
  { clientName: "Titan Europe", sector: "Industrials", priority: "High", reason: "Relationship recently established", confidence: "High", nextAction: "Prioritise onboarding meeting to secure the full banking relationship." },
  { clientName: "Brora", sector: "Consumer & Retail", priority: "Medium", reason: "Expansion strategy under way", confidence: "Medium", nextAction: "Progress the growth financing conversation this week." },
  { clientName: "Bluestone National Park Resort", sector: "Real Estate", priority: "Medium", reason: "Sustainability initiatives identified", confidence: "Medium", nextAction: "Bring sustainability-linked financing options to the next call." },
  { clientName: "Mechatherm", sector: "Industrials", priority: "Medium", reason: "Export activity identified", confidence: "Medium", nextAction: "Contact to explore trade finance and FX solutions." }
];

const COVERAGE_OPPORTUNITIES = [
  { clientName: "PureGym", category: "Growth Financing", context: "Continued business growth supports a growth financing facility.", priority: "High", confidence: "Medium", action: "Discuss growth financing and treasury solutions." },
  { clientName: "Mechatherm", category: "Trade Finance", context: "Export Finance Bond Scheme usage signals active trade finance needs.", priority: "High", confidence: "High", action: "Offer a trade finance and FX facility review." },
  { clientName: "Mutual Energy", category: "Sustainability Financing", context: "Energy sector transition themes support sustainability-linked structures.", priority: "High", confidence: "Medium", action: "Propose infrastructure and sustainability-linked financing." },
  { clientName: "Titan Europe", category: "Supply Chain Finance", context: "Recently switched relationship opens a wider product conversation.", priority: "Medium", confidence: "Medium", action: "Introduce a supply chain finance programme." },
  { clientName: "Brora", category: "Cross Sell", context: "Expansion strategy supports both growth financing and trade finance.", priority: "Medium", confidence: "Medium", action: "Bundle growth financing with an international trade facility." },
  { clientName: "Bluestone National Park Resort", category: "Sustainability Financing", context: "Sustainability initiatives support a sustainability-linked facility.", priority: "Medium", confidence: "Medium", action: "Introduce sustainability-linked financing options." },
  { clientName: "Whispering Smith", category: "International Payments", context: "International expansion and Far East imports support cross-border payments coverage.", priority: "Medium", confidence: "Medium", action: "Discuss treasury and cross-border payment solutions." }
];

const COVERAGE_GAPS = [
  { clientName: "Whispering Smith", relationshipSummary: "International expansion under way; no cross-border payments facility currently held.", opportunityArea: "International Payments", capability: "Cross-border payments & FX", priority: "Medium", recommendation: "Discuss treasury and cross-border payment solutions." },
  { clientName: "NFU Mutual", relationshipSummary: "Digital transformation active; core treasury relationship not yet deepened.", opportunityArea: "Treasury Optimisation", capability: "Liquidity management", priority: "Medium", recommendation: "Explore liquidity management opportunities." },
  { clientName: "Camden Group", relationshipSummary: "Business growth reported; no active banking facility on file.", opportunityArea: "Full Banking Relationship", capability: "Corporate Banking", priority: "High", recommendation: "Open a coverage conversation to establish a banking relationship." },
  { clientName: "GM Marketing", relationshipSummary: "Growing retail brand-building business; no treasury or working capital coverage.", opportunityArea: "Working Capital", capability: "Corporate Banking", priority: "Medium", recommendation: "Introduce working capital facility options." },
  { clientName: "Stonegate", relationshipSummary: "Business growth supported through a trusted relationship; cross-sell into markets/FX not yet explored.", opportunityArea: "Treasury & FX", capability: "Global Markets", priority: "Medium", recommendation: "Explore treasury and FX hedging opportunities." },
  { clientName: "Asta", relationshipSummary: "Innovating within the insurance market; advisory relationship not yet established.", opportunityArea: "Insurance-Linked Advisory", capability: "Investment Banking", priority: "Low", recommendation: "Introduce treasury and capital structuring advisory." }
];

const COVERAGE_EVENTS = [
  { clientName: "PureGym", summary: "Continued business growth reported.", opportunity: "Growth financing & working capital", discussionTopic: "Growth financing, treasury and working capital." },
  { clientName: "Mechatherm", summary: "Active use of a UK Export Finance Bond Support Scheme.", opportunity: "Trade finance & FX", discussionTopic: "Trade finance capacity and FX risk management." },
  { clientName: "Mutual Energy", summary: "Navigating the evolving energy sector.", opportunity: "Infrastructure & sustainability-linked financing", discussionTopic: "Infrastructure financing and sustainability-linked structures." },
  { clientName: "NFU Mutual", summary: "Digital transformation programme under way.", opportunity: "Treasury technology advisory", discussionTopic: "Treasury technology and payments modernisation." },
  { clientName: "Titan Europe", summary: "Recently switched its banking relationship.", opportunity: "Full banking relationship", discussionTopic: "Onboarding and relationship consolidation." },
  { clientName: "Brora", summary: "Pursuing an ambitious expansion strategy.", opportunity: "Growth & trade finance", discussionTopic: "Growth financing and international trade finance." },
  { clientName: "Bluestone National Park Resort", summary: "Sustainability initiatives under way.", opportunity: "Sustainability-linked facility", discussionTopic: "Sustainability-linked financing structures." }
];

const COVERAGE_NEXT_ACTIONS = [
  { clientName: "PureGym", action: "Call PureGym this week.", reason: "Growth initiative detected.", discussion: "Working capital and treasury solutions.", products: ["Corporate Banking", "Global Markets"], priority: "High", confidence: "High" },
  { clientName: "Mutual Energy", action: "Meet Mutual Energy.", reason: "Energy sector transformation.", discussion: "Infrastructure financing opportunities.", products: ["Investment Banking", "Leveraged Finance"], priority: "High", confidence: "Medium" },
  { clientName: "Mechatherm", action: "Contact Mechatherm.", reason: "Export activity identified.", discussion: "Trade finance and FX solutions.", products: ["Corporate Banking", "Global Markets"], priority: "Medium", confidence: "Medium" },
  { clientName: "Titan Europe", action: "Meet Titan Europe.", reason: "Banking relationship recently established.", discussion: "Full banking relationship onboarding.", products: ["Corporate Banking"], priority: "High", confidence: "High" },
  { clientName: "NFU Mutual", action: "Contact NFU Mutual.", reason: "Digital transformation programme under way.", discussion: "Treasury technology and liquidity management.", products: ["Investment Banking", "Global Markets"], priority: "Medium", confidence: "Medium" }
];

/* ---------------- Manager Dashboard — dGTL Pulse Insights ---------------- */
/* Portfolio-level intelligence only — client-specific business context,
   suggested products, and next-best-actions live in Coverage Intelligence
   and the Client Workspace instead, so this page never duplicates them. */

/* Structured so each priority can resolve a real recommended owner (via
   CLIENTS) and a real linked opportunity — every recommendation ends in an
   action, never just a description. */
const MANAGER_EXECUTIVE_PRIORITIES = [
  { title: "Review the Mechatherm relationship", clientName: "Mechatherm", linkedOppId: "OPP-1006", reason: "40 days without engagement despite active export activity." },
  { title: "Re-engage Titan Europe", clientName: "Titan Europe", linkedOppId: "OPP-2002", reason: "Onboarding window has gone quiet since the relationship switch." },
  { title: "Schedule an infrastructure financing discussion", clientName: "Mutual Energy", linkedOppId: "OPP-1007", reason: "Active infrastructure financing advisory opportunity is progressing well." },
  { title: "Review Brora's expansion strategy", clientName: "Brora", linkedOppId: "OPP-2003", reason: "Growth financing conversation is open alongside the expansion strategy." }
];

/* ---------------- Task management (My Tasks) ---------------- */
const TASK_STATUSES = ["Open", "In Progress", "Completed", "Dismissed"];
const TASK_SOURCES = ["dGTL Pulse Recommendation", "Manager", "Manual", "Opportunity", "Meeting"];

const TASK_SEED = [
  { id: "TASK-1", title: "Call PureGym", clientName: "PureGym", priority: "High", owner: "rm-arjun", dueDate: iso(-1), status: "Open", source: "dGTL Pulse Recommendation" },
  { id: "TASK-2", title: "Review Mechatherm", clientName: "Mechatherm", priority: "High", owner: "rm-arjun", dueDate: iso(0), status: "Open", source: "Manager" },
  { id: "TASK-3", title: "Meeting with Mutual Energy", clientName: "Mutual Energy", priority: "Medium", owner: "rm-arjun", dueDate: iso(-4), status: "Open", source: "Meeting" },
  { id: "TASK-4", title: "Prepare Brora Brief", clientName: "Brora", priority: "Medium", owner: "rm-arjun", dueDate: iso(-6), status: "Open", source: "Manual" }
];

/* ---------------- Public sources ---------------- */
/* Read-only citation list. Every client and fact used across Pipeline,
   Coverage Intelligence and Manager View traces back to one of these
   publicly reported items — nothing beyond this single fact per client
   is asserted as real; all opportunity content built from it is clearly
   illustrative, and no deal value or transaction is invented. */
const REFERENCE_CLIENTS = [
  { company: "Whispering Smith", fact: "Supported with international expansion, global payments and imports from the Far East." },
  { company: "Asta", fact: "Supported innovation within the global insurance market." },
  { company: "Brora", fact: "UK cashmere brand supported through an ambitious expansion strategy." },
  { company: "Bluestone National Park Resort", fact: "Supported on sustainability initiatives." },
  { company: "Camden Group", fact: "Supported business growth." },
  { company: "GM Marketing", fact: "Supported building the brand profile of retail products." },
  { company: "Mechatherm", fact: "Used a UK Export Finance Bond Support Scheme." },
  { company: "Mutual Energy", fact: "Supported navigating the evolving energy sector." },
  { company: "NFU Mutual", fact: "Supported digital transformation." },
  { company: "PureGym", fact: "Supported business growth." },
  { company: "Stonegate", fact: "Supported business growth through a trusted relationship." },
  { company: "Titan Europe", fact: "Switched its banking relationship." }
];

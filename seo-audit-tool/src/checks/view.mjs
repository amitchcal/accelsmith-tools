// Prepares what was read for the checks: page types, main text, who links to whom, business data.
import { CHECKS } from '../checks-data.mjs';
import { countWords } from '../read/html.mjs';
import { decide, parseRobots } from '../read/robots.mjs';

export const plain = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
export const QUESTION = /^(who|what|when|where|why|how|which|can|do|does|is|are|should)\b/i;
export const isQuestion = (t) => /\?\s*$/.test(t) || QUESTION.test(t.trim());
/** A heading that a visitor sees as a question. "summary" is the visible line of a fold-out answer, "dt" the question of a list. */
export const questionBlocks = (p) => p.blocks.map((b, i) => ({ ...b, i })).filter((b) => !b.hidden && b.t && ((b.level && isQuestion(b.t)) || (['summary', 'dt'].includes(b.tag) && isQuestion(b.t))) && !['nav', 'footer'].includes(b.in));
/** The first block of text after a question heading, up to the next heading. */
export function answerAfter(p, q) { for (const b of p.blocks.slice(q.i + 1)) { if (b.hidden) continue; if (b.level || b.tag === 'summary' || b.tag === 'dt') return null; if (b.main === q.main && b.t) return b; } return null; }

const TYPES = CHECKS.page_types.order, hit = (text, words) => words.some((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-_ ]?')}`, 'iu').test(text));
/** First match wins. The last part of the path is asked first, then the title, then the main heading. */
export function typeOf(p, homePath, name = '') {
  if (p.path === '/' || p.path === homePath) return 'home';
  const last = decodeURIComponent(safe(p.path.split('?')[0].replace(/\/$/, '').split('/').pop().replace(/\.\w+$/, ''))), own = plain(name);
  const cut = (t) => String(t || '').split(/\s[|–—·-]\s/).filter((x) => plain(x) !== own).join(' '); // the business name says nothing about the page
  for (const text of [last, cut(p.title), p.blocks.find((b) => b.level === 1)?.t || '']) for (const t of TYPES) if (t.type !== 'home' && hit(text, t.match)) return t.type;
  return 'other';
}
const safe = (s) => { try { decodeURIComponent(s); return s; } catch { return s.replace(/%/g, '%25'); } };

export function view({ model, pages, request, types = {}, crawlers = CHECKS.ai_crawlers, today = new Date() }) {
  const live = request.environment === 'live', home = model.home?.path || '/', s = { model, request, live, preview: !live, home, name: request.site_name || '', local: !!request.local_business, crawlers, today, status: model.status, robots: parseRobots(model.robots?.text || ''), domain: model.place?.live || request.live_domain };
  s.pages = pages.filter((p) => p.kind === 'page').map((p) => {
    const main = p.blocks.filter((b) => b.main && !b.hidden), q = { ...p };
    q.isHome = p.path === home; q.guess = typeOf(p, home, s.name); q.type = types[p.path] || q.guess; q.main = main.map((b) => b.t).join('\n'); q.mainWords = countWords(q.main); q.h1 = p.blocks.filter((b) => b.level === 1 && !b.hidden).map((b) => b.t);
    q.noindexTag = p.robots.find((r) => /\b(noindex|none)\b/i.test(r)) || null; q.noindexHeader = live && /\b(noindex|none)\b/i.test(p.header_robots || '') ? p.header_robots : null; q.noindex = !!(q.noindexTag || q.noindexHeader);
    q.elsewhere = p.canonicals.length > 0 && p.canonicals.every((c) => c.path !== p.path); q.index = !q.noindex && !q.elsewhere; return q;
  });
  s.byPath = new Map(s.pages.map((p) => [p.path, p])); s.ix = s.pages.filter((p) => p.index); s.homePage = s.byPath.get(home);
  s.final = (path) => s.status[path]?.final ?? path;
  s.inlinks = new Map(); for (const p of s.pages) for (const l of p.links) if (l.path && !l.same) { const to = s.final(l.path); if (to === p.path) continue; if (!s.inlinks.has(to)) s.inlinks.set(to, []); s.inlinks.get(to).push({ from: p.path, text: l.text, asked: l.path }); }
  s.listed = new Set(model.sitemaps.filter((m) => m.ok).flatMap((m) => m.urls).map((u) => pathOf(s, u)).filter(Boolean)); s.sitemapOk = model.sitemaps.some((m) => m.ok);
  s.may = (agent, path = '/') => decide(s.robots, agent, path);
  s.nodes = s.pages.flatMap((p) => nodesOf(p)); s.toPath = (url) => pathOf(s, url);
  return s;
}
/** The path of an address on this site, for addresses found in files. */
export function pathOf(s, url) {
  let u; try { u = new URL(url, `https://${s.domain}/`); } catch { return null; } const h = u.hostname.toLowerCase().replace(/^www\./, ''), pl = s.model.place, rest = u.pathname + u.search;
  if (h === s.domain) return rest; const o = pl && new URL(pl.origin); if (o && h === o.hostname.replace(/^www\./, '') && u.port === o.port) return u.pathname.startsWith(pl.folder) ? `/${rest.slice(pl.folder.length)}` : rest; return null;
}

/* ---------- structured data ---------- */
export const typesOf = (n) => [].concat(n?.['@type'] || []).filter((t) => typeof t === 'string').map((t) => t.replace(/^https?:\/\/schema\.org\/|^schema:/i, ''));
const LOCAL = new Set('LocalBusiness AnimalShelter ArchiveOrganization AutomotiveBusiness AutoBodyShop AutoDealer AutoPartsStore AutoRental AutoRepair AutoWash GasStation MotorcycleDealer MotorcycleRepair ChildCare Dentist DryCleaningOrLaundry EmergencyService FireStation Hospital PoliceStation EmploymentAgency EntertainmentBusiness AdultEntertainment AmusementPark ArtGallery Casino ComedyClub MovieTheater NightClub FinancialService AccountingService AutomatedTeller BankOrCreditUnion InsuranceAgency FoodEstablishment Bakery BarOrPub Brewery CafeOrCoffeeShop Distillery FastFoodRestaurant IceCreamShop Restaurant Winery GovernmentOffice PostOffice HealthAndBeautyBusiness BeautySalon DaySpa HairSalon HealthClub NailSalon TattooParlor HomeAndConstructionBusiness Electrician GeneralContractor HVACBusiness HousePainter Locksmith MovingCompany Plumber RoofingContractor InternetCafe LegalService Attorney Notary Library LodgingBusiness BedAndBreakfast Campground Hostel Hotel Motel Resort SkiResort VacationRental MedicalBusiness CommunityHealth Dermatology DietNutrition Emergency Geriatric Gynecologic MedicalClinic Midwifery Nursing Obstetric Oncologic Optician Optometric Otolaryngologic Pediatric Pharmacy Physician Physiotherapy PlasticSurgery Podiatric PrimaryCare Psychiatric PublicHealth ProfessionalService RadioStation RealEstateAgent RecyclingCenter SelfStorage ShoppingCenter SportsActivityLocation BowlingAlley ExerciseGym GolfCourse PublicSwimmingPool SportsClub StadiumOrArena TennisComplex Store BikeStore BookStore ClothingStore ComputerStore ConvenienceStore DepartmentStore ElectronicsStore Florist FurnitureStore GardenStore GroceryStore HardwareStore HobbyShop HomeGoodsStore JewelryStore LiquorStore MensClothingStore MobilePhoneStore MovieRentalStore MusicStore OfficeEquipmentStore OutletStore PawnShop PetStore ShoeStore SportingGoodsStore TireShop ToyStore WholesaleStore TelevisionStation TouristInformationCenter TravelAgency VeterinaryCare'.split(' '));
const ORG = new Set('Organization Airline Consortium Cooperative Corporation EducationalOrganization CollegeOrUniversity ElementarySchool HighSchool MiddleSchool Preschool School FundingScheme GovernmentOrganization LibrarySystem LocalBusiness MedicalOrganization DiagnosticLab VeterinaryCare NewsMediaOrganization NGO OnlineBusiness OnlineStore PerformingGroup DanceGroup MusicGroup TheaterGroup PoliticalParty Project ResearchOrganization SearchRescueOrganization SportsOrganization SportsTeam WorkersUnion Brand'.split(' '));
export const isLocal = (n) => typesOf(n).some((t) => LOCAL.has(t)), isPerson = (n) => typesOf(n).includes('Person'), isOrg = (n) => isLocal(n) || typesOf(n).some((t) => ORG.has(t));
export const isType = (n, ...t) => typesOf(n).some((x) => t.includes(x));
export const has = (n, k) => { const v = n[k]; return v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); };
/** Every item in the structured data of a page. "ref" = only a pointer to an item described elsewhere. */
export function nodesOf(p) {
  const out = [], go = (n, o) => {
    if (Array.isArray(n)) return n.forEach((x) => go(x, o)); if (!n || typeof n !== 'object') return;
    const keys = Object.keys(n).filter((k) => !['@context', '@type', '@id', 'name', 'url'].includes(k)), t = typesOf(n);
    if (t.length) out.push({ node: n, types: t, page: p.path, line: o.line, top: o.top, parent: o.parent, ref: '@id' in n && !keys.length && !o.top }); 
    for (const [k, v] of Object.entries(n)) if (k !== '@context' && v && typeof v === 'object') go(v, { ...o, top: o.top && k === '@graph', parent: k === '@graph' ? null : t[0] || o.parent });
  };
  for (const b of p.jsonld) if (b.data) go(b.data, { line: b.line, top: true, parent: null });
  return out;
}
/** Items with the same @id describe one thing. Their details are put together over the whole site. */
export function merged(nodes) {
  const by = new Map(), out = []; for (const n of nodes) { const id = n.node['@id']; if (id && by.has(id)) { const m = by.get(id); for (const [k, v] of Object.entries(n.node)) if (!has(m.node, k)) m.node[k] = v; } else { const m = { ...n, node: { ...n.node } }; if (id) by.set(id, m); out.push(m); } } return out;
}

/* ---------- results ---------- */
const RANK = { none: 0, info: 0, low: 1, medium: 2, high: 3, critical: 4 };
export const quote = (t, n = 140) => `“${String(t).replace(/\s+/g, ' ').trim().slice(0, n)}${String(t).trim().length > n ? '…' : ''}”`;
export const pass = (detail, page = '/') => ({ status: 'pass', severity: 'none', evidence: [{ page, detail }], pages: [] });
export const skip = (reason) => ({ status: 'not_assessed', severity: 'none', evidence: [], pages: [], reason });
/** faults = [{ page, detail, status, severity }]. Takes the worst status and severity found on any page. site = it concerns the whole site, not single pages. */
export function report(faults, okText, { site = false, confidence = 'high', home = '/' } = {}) {
  if (!faults.length) return pass(okText, home);
  const status = faults.some((f) => f.status === 'fail') ? 'fail' : 'warn', severity = faults.map((f) => f.severity).sort((a, b) => RANK[b] - RANK[a])[0];
  return { status, severity, confidence, evidence: faults.map((f) => ({ page: f.page, detail: f.detail })), pages: site ? [] : [...new Set(faults.map((f) => f.page))] };
}
export const warn = (severity, page, detail) => ({ status: 'warn', severity, page, detail });
export const fail = (severity, page, detail) => ({ status: 'fail', severity, page, detail });

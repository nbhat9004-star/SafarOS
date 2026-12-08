import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const TEMPLATE_AGENCY_ID = 'demo-safaros-agency';
const DEMO_COLLECTIONS = [
  'leads', 'clients', 'suppliers', 'quotations', 'packages', 'itineraries',
  'bookings', 'vehicles', 'drivers', 'invoices', 'payments',
  'customerReceivables', 'supplierPayables', 'expenses',
  'financialTransactions', 'communications', 'followUps', 'tasks', 'activities',
];

export const DEMO_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export function hashDemoToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function remap(value, idMap, agencyId) {
  if (Array.isArray(value)) return value.map((item) => remap(item, idMap, agencyId));
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string') {
      if (value === TEMPLATE_AGENCY_ID) return agencyId;
      return idMap.get(value) || value;
    }
    return value;
  }
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === '_id') continue;
    if (key === 'agencyId') out[key] = agencyId;
    else out[key] = remap(item, idMap, agencyId);
  }
  return out;
}

export async function createIsolatedDemoWorkspace(db, { name, email, ip }) {
  const template = await db.collection('agencies').findOne({ id: TEMPLATE_AGENCY_ID, isDemo: true });
  if (!template) throw new Error('The SafarOS demo workspace is not seeded yet.');

  const nowDate = new Date();
  const now = nowDate.toISOString();
  const agencyId = uuidv4();
  const userId = uuidv4();
  const slugBase = String(name || 'SafarOS Demo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 30) || 'safaros-demo';
  const slug = `${slugBase}-${agencyId.slice(0, 8)}`;
  const expiresAt = new Date(nowDate.getTime() + DEMO_LIFETIME_MS).toISOString();

  const sourceDocs = {};
  const idMap = new Map();
  for (const collectionName of DEMO_COLLECTIONS) {
    const docs = await db.collection(collectionName).find({ agencyId: TEMPLATE_AGENCY_ID }).toArray();
    sourceDocs[collectionName] = docs;
    for (const doc of docs) {
      if (doc.id && !idMap.has(doc.id)) idMap.set(doc.id, uuidv4());
    }
  }

  idMap.set('demo-safaros-manager', userId);

  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  await db.collection('agencies').insertOne({
    id: agencyId,
    name: String(name || 'SafarOS Demo Agency').slice(0, 120),
    slug,
    plan: 'trial',
    status: 'active',
    isDemo: true,
    demoExpiresAt: expiresAt,
    setupCompleted: true,
    email,
    city: template.city || 'Srinagar',
    country: template.country || 'India',
    currency: template.currency || 'INR',
    timezone: template.timezone || 'Asia/Kolkata',
    quotationSeq: template.quotationSeq || 1,
    bookingSeq: template.bookingSeq || 1,
    invoiceSeq: template.invoiceSeq || 1,
    paymentSeq: template.paymentSeq || 1,
    createdAt: now,
    demoTemplateAgencyId: TEMPLATE_AGENCY_ID,
  });

  try {
    for (const collectionName of DEMO_COLLECTIONS) {
      const docs = sourceDocs[collectionName].map((doc) => {
        const cloned = remap(doc, idMap, agencyId);
        cloned.id = idMap.get(doc.id) || uuidv4();
        cloned.agencyId = agencyId;
        cloned.isDemo = true;
        return cloned;
      });
      if (docs.length) await db.collection(collectionName).insertMany(docs, { ordered: false });
    }

    await db.collection('users').insertOne({
      id: userId,
      agencyId,
      name: String(name || 'Demo Visitor').slice(0, 120),
      email,
      passwordHash,
      role: 'demo_viewer',
      status: 'active',
      isDemo: true,
      createdAt: now,
    });
  } catch (error) {
    // Remove only this newly-created tenant if provisioning fails.
    await Promise.all(DEMO_COLLECTIONS.map((collectionName) => db.collection(collectionName).deleteMany({ agencyId })));
    await db.collection('users').deleteMany({ agencyId });
    await db.collection('agencies').deleteOne({ id: agencyId });
    throw error;
  }

  return { agencyId, userId, role: 'demo_viewer', expiresAt, ip: ip || '' };
}

/**
 * Mock API data for the responsive check.
 *
 * Deliberately awkward: long names, long unbroken emails, big amounts. A layout
 * that only works with short text is not responsive. All values are made up.
 */
const LONG_EMAIL = 'priyanka.chandrasekharan.venkataraman@exampleenterprises.co.in';
const LONG_NAME = 'Priyanka Chandrasekharan Venkataraman';
const LONG_SALON = 'Royal Heritage Unisex Beauty Salon & Wellness Spa (Koramangala 5th Block)';
const now = Date.now();
const ago = (days) => new Date(now - days * 86_400_000).toISOString();
const ahead = (days) => new Date(now + days * 86_400_000).toISOString();
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));

export const IMG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="#fdba74"/></svg>',
  );

const hours = Object.fromEntries(
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((d) => [d, '10:00 AM - 08:30 PM']),
);

const salons = times(14, (i) => ({
  id: `salon-${i}`,
  business_name: i % 3 === 0 ? LONG_SALON : `Glow Studio ${i}`,
  business_type: 'unisex_salon',
  salon_type: i % 4 === 1 ? 'regular_buyer' : 'salon',
  owner_name: LONG_NAME,
  owner_email: LONG_EMAIL,
  email: LONG_EMAIL,
  phone: '+919876543210',
  city: 'Thiruvananthapuram',
  state: 'Kerala',
  pincode: '695001',
  latitude: 8.524139,
  longitude: 76.936638,
  address_line1: '4th Floor, Prestige Commercial Complex, Mahatma Gandhi Road',
  is_active: i % 2 === 0,
  is_verified: i % 3 !== 0,
  registration_fee_paid: i % 2 === 0,
  average_rating: 4.7,
  total_reviews: 1284,
  created_at: ago(40 + i),
  approved_at: ago(38 + i),
  registration_paid_at: ago(36 + i),
  gst_number: '32ABCDE1234F1Z5',
  pan_number: 'ABCDE1234F',
  agreement_document_url: 'agreements/a.pdf',
  documents: {
    business_hours: { ...hours, sunday: 'Closed' },
    facilities: { facility_parking: true, facility_air_conditioning: true, facility_card_payment: true },
  },
  profiles: { full_name: LONG_NAME, email: LONG_EMAIL, phone: '+919876543210' },
  assigned_rm: 'rm-0',
  rm_profiles: { id: 'rm-0', employee_id: 'RM-2026-0000', profiles: { full_name: LONG_NAME } },
  vendor_id: i % 2 ? null : 'v',
  join_request_id: 'jr',
}));

const requests = salons.slice(0, 10).map((s, i) => ({
  ...s,
  id: `req-${i}`,
  rm_id: 'rm-0',
  request_type: i % 2 ? 'regular_buyer' : 'salon',
  outlet: 'single',
  is_gst: true,
  business_address: '4th Floor, Prestige Commercial Complex, Mahatma Gandhi Road, Thiruvananthapuram',
  registration_certificate: 'agreements/a.pdf',
  opening_time: '10:00',
  closing_time: '20:30',
  submitted_at: ago(i),
  gallery_images: [IMG, IMG, IMG],
  cover_image_url: IMG,
  services_offered: {
    hair_care: [
      { name: 'Keratin Smoothening Treatment with Deep Conditioning', price: 12500, duration_minutes: 180, gender_category: 'female', description: 'Includes wash, blow-dry and home-care kit for four weeks.' },
      { name: 'Haircut', price: 350, duration_minutes: 30, gender_category: 'male' },
    ],
  },
  documents: {
    ...s.documents,
    logo: IMG,
    email: LONG_EMAIL,
    phone: '+919876543210',
    special_notes: 'Owner prefers calls after 6 PM.',
    extra: { some_really_long_key_name_for_layout_testing: 'https://example.com/a/very/long/path/that/does/not/wrap' },
  },
  rm_profile: { total_score: 1240, territories: 'Kerala, Tamil Nadu', profiles: { full_name: LONG_NAME, email: LONG_EMAIL, phone: '+919876543210' } },
}));

const ROLES = ['admin', 'relationship_manager', 'vendor', 'regular_buyer', 'customer'];
const users = times(10, (i) => ({
  id: `u-${i}`,
  full_name: i % 2 ? LONG_NAME : `Asha ${i}`,
  email: LONG_EMAIL,
  phone: '+919876543210',
  user_role: ROLES[i % 5],
  salon_id: 'salon-0',
  is_active: i % 3 !== 2,
  created_at: ago(i * 9),
}));

const rms = times(6, (i) => ({
  id: `rm-${i}`,
  employee_id: `RM-2026-000${i}`,
  performance_score: 12450 - i * 100,
  total_salons_added: 124,
  total_approved_salons: 98,
  pending_requests_count: 12,
  joining_date: ago(200),
  is_active: true,
  assigned_territories: ['Thiruvananthapuram', 'Kochi', 'Kozhikode'],
  manager_notes: 'Strong performer in the southern region.',
  profiles: { full_name: LONG_NAME, email: LONG_EMAIL, phone: '+919876543210', created_at: ago(200), is_active: true },
}));

const bookings = times(10, (i) => ({
  id: `b-${i}`,
  booking_number: `BK-2026-00${i}`,
  salon_id: 'salon-0',
  booking_date: ago(i).slice(0, 10),
  time_slots: ['10:30 AM'],
  status: ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'][i % 5],
  profiles: { full_name: LONG_NAME, email: LONG_EMAIL, phone: '+919876543210' },
  salons: { business_name: LONG_SALON, city: 'Thiruvananthapuram' },
  services: [{ service_name: 'Keratin Smoothening Treatment with Deep Conditioning' }, { service_name: 'Haircut' }],
  service_price: 12500,
  convenience_fee: 1250,
  discount_amount: 500,
  subtotal_service_price: 13000,
  coupon_code: 'WELCOMEBACKOFFER2026',
  total_amount: 13750,
  final_amount: 13750,
  notes: 'Please keep a wheelchair-accessible chair ready.',
}));

const products = times(10, (i) => ({
  id: `p-${i}`,
  name: i % 2 ? 'Professional Keratin Repair Deep Nourishing Hair Serum with Argan Oil' : `Hair Serum ${i}`,
  brand: "L'Oréal Professionnel",
  sku: `LUB-HS-250-${i}`,
  price: 12499,
  discount_price: i % 2 ? 9999 : null,
  discount_percentage: 20,
  b2b_discount_price: 8499,
  category: ['hair-care', 'skin-care', 'tools'][i % 3],
  stock_quantity: i * 2,
  is_active: i % 4 !== 3,
  is_featured: i % 3 === 0,
  image_urls: i % 3 ? [IMG, IMG, IMG] : [],
  tags: ['bestseller', 'organic'],
  weight: '250ml',
  badge_label: i % 4 === 0 ? 'Salon favourite' : null,
}));

const orders = times(10, (i) => ({
  id: `o-${i}`,
  order_number: `ORD-20261218-A1B2C3D${i}`,
  status: ['paid', 'shipped', 'delivered', 'cancelled', 'pending'][i % 5],
  payment_status: i % 5 === 4 ? 'pending' : 'completed',
  razorpay_payment_id: 'pay_NXhj67fGHJkl90',
  total_amount: 124999,
  created_at: ago(i),
  courier_name: i % 5 === 1 ? 'Delhivery' : '',
  tracking_number: i % 5 === 1 ? 'DLV1234567890123' : '',
  salon_id: i % 3 ? 'salon-0' : null,
  profiles: { full_name: LONG_NAME, phone: '+919876543210', user_role: ['vendor', 'regular_buyer', 'customer'][i % 3] },
  shipping_address: { street: '4th Floor, Prestige Commercial Complex', city: 'Thiruvananthapuram', state: 'Kerala', postal_code: '695001', country: 'India', phone: '+919876543210' },
  items: [
    { product_name: 'Professional Keratin Repair Deep Nourishing Hair Serum', quantity: 10, unit_price: 12499, total_price: 124990 },
    { product_name: 'Comb', quantity: 1, unit_price: 9, total_price: 9 },
  ],
}));

const coupons = times(8, (i) => ({
  id: `c-${i}`,
  code: i % 2 ? 'WELCOMEBACKOFFER2026' : `SAVE${i}0`,
  title: 'Flat 20% off on all bridal and party make-up packages',
  scope: i % 2 ? 'vendor' : 'platform',
  salon_id: i % 2 ? 'salon-0' : null,
  funded_by: 'platform',
  applies_to: ['service', 'convenience_fee', 'product'][i % 3],
  discount_type: 'percentage',
  discount_value: 20,
  max_discount_cap: 300,
  min_order_amount: 500,
  first_time_scope: i % 2 ? 'platform' : null,
  usage_limit_total: 1000,
  used_count: 412,
  valid_from: ago(10),
  valid_until: ahead(30),
  is_active: i % 3 !== 2,
  show_in_shop: i % 3 === 2,
}));

const banners = times(4, (i) => ({
  id: `bn-${i}`,
  title: i % 2 ? 'Flat 10% OFF on every bridal package booked this festive week' : 'New Year',
  image_url: IMG,
  link_url: 'https://www.lubist.com/salons/thiruvananthapuram?utm_source=banner&utm_campaign=festive',
  is_active: i % 2 === 0,
  sort_order: i,
  placement: i % 2 ? 'shop' : 'home',
  audience: ['all', 'b2b', 'retail', 'all'][i],
}));

const shopCategories = times(7, (i) => ({
  id: `sc-${i}`,
  name: i === 1 ? 'Professional Salon Equipment & Furniture' : ['Hair Care', 'x', 'Skin Care', 'Makeup', 'Nail Care', 'Sun Care', 'Body Care'][i],
  slug: `cat-${i}`,
  image_url: i % 3 ? IMG : null,
  sort_order: i,
  is_active: i !== 4,
  product_count: i * 3,
}));

const collectionItems = times(6, (i) => ({
  product_id: `p-${i}`,
  sort_order: i,
  name: products[i].name,
  image_url: IMG,
  is_active: products[i].is_active,
  stock_quantity: products[i].stock_quantity,
}));

const shopCollections = [
  { kind: 'flash_deal', title: 'Weekend flash deal on professional hair colour and care', ends_at: ahead(2) },
  { kind: 'row', title: 'Salon favourites', subtitle: 'Professional picks from Matrix, Wella, Schwarzkopf and L’Oréal Professionnel' },
  { kind: 'row', title: 'Summer skin', starts_at: ahead(20), ends_at: ahead(60) },
  { kind: 'row', title: 'Bulk-buy for your salon', audience: 'b2b', is_active: false },
].map((c, i) => ({
  id: `col-${i}`, slug: `col-${i}`, subtitle: null, image_url: null, audience: 'all', is_active: true,
  starts_at: null, ends_at: null, sort_order: i, items: i === 3 ? [] : collectionItems, ...c,
}));

const post = (i) => ({
  id: `post-${i}`,
  title: 'How Often Should You Really Get a Professional Hair Spa Treatment in Delhi?',
  slug: 'how-often-should-you-really-get-a-professional-hair-spa-treatment-in-delhi',
  excerpt: 'Where to get a hair spa and what it costs.',
  content: '<h2>What a hair spa does</h2><p>It conditions the scalp and hair.</p><ul><li>Wash</li><li>Steam</li></ul>',
  status: ['published', 'draft', 'archived'][i % 3],
  published_at: i % 3 === 0 ? ago(5) : null,
  focus_keyword: i % 2 ? 'hair spa in delhi' : '',
  reading_minutes: 4,
  cover_image_url: IMG,
  cover_image_alt: 'Hair spa',
  tags: ['hair', 'spa', 'bridal makeup'],
  faqs: [{ question: 'How often should I get a hair spa?', answer: 'Every four to six weeks.' }],
  author_name: 'Team Lubist',
  meta_title: '',
  meta_description: '',
  updated_at: ago(1),
});

const campaigns = ['draft', 'scheduled', 'sent', 'failed'].map((status, i) => ({
  id: `n-${i}`,
  title: '{first_name}, your skin deserves a festive facial this weekend',
  body: '20% off at top salons in {city} this week. Book now and get a free head massage with every facial.',
  image_url: i % 2 ? IMG : null,
  status,
  action: { type: 'offers' },
  filters: { cities: ['Thiruvananthapuram', 'Delhi'] },
  created_at: ago(3),
  scheduled_at: ahead(2),
  sent_at: ago(1),
  targeted_count: 12450,
  pushed_count: 8400,
  opened_count: 1260,
  failed_count: 12,
  last_error: status === 'failed' ? 'Expo push service returned 503 Service Unavailable' : null,
}));

const config = (id, config_key, config_value, config_type, description) => ({
  id, config_key, config_value, config_type, description, is_active: true, updated_at: ago(3), updated_by: LONG_EMAIL,
});

const categories = times(6, (i) => ({
  id: `cat-${i}`,
  name: i % 2 ? 'Bridal & Party Make-up Packages' : 'Hair',
  description: 'Cuts, colour, styling and treatments for every hair type and length.',
  icon_url: i % 2 ? IMG : '',
  display_order: i,
  is_active: i !== 3,
}));
const subcategories = times(3, (i) => ({
  id: `sub-${i}`,
  parent_category_id: 'cat-0',
  name: 'Keratin Smoothening Treatment',
  description: 'Long-lasting smoothening with deep conditioning.',
  sub_subcategory_count: i,
  display_order: i,
  is_active: true,
  icon_url: '',
}));

const leads = times(10, (i) => ({
  id: `l-${i}`,
  shop_name: LONG_SALON,
  owner_name: LONG_NAME,
  shop_type: 'Unisex Salon',
  phone: '9876543210',
  email: LONG_EMAIL,
  location: '4th Floor, Prestige Commercial Complex, Mahatma Gandhi Road, Thiruvananthapuram',
  status: ['new', 'contacted', 'approved', 'rejected'][i % 4],
  admin_notes: 'Called twice, interested. Follow up next week.',
  created_at: ago(i),
}));
const applicants = times(10, (i) => ({
  id: `a-${i}`,
  application_number: `CAR-2026-0000${i}`,
  full_name: LONG_NAME,
  email: LONG_EMAIL,
  phone: '9876543210',
  age: 27,
  highest_qualification: 'Bachelor of Business Administration',
  permanent_address: '4th Floor, Prestige Commercial Complex, Mahatma Gandhi Road, Thiruvananthapuram',
  cover_letter: 'I have three years of field-sales experience across Kerala.',
  resume_url: 'x',
  photo_url: 'x',
  status: ['pending', 'shortlisted', 'interview_scheduled', 'hired', 'rejected'][i % 5],
  created_at: ago(i),
}));

const activity = [
  ['vendor_request_submitted', { business_name: LONG_SALON, business_type: 'salon', city: 'Thiruvananthapuram', state: 'Kerala' }],
  ['email_failed', { email_type: 'vendor_approval', recipient: LONG_EMAIL, error: 'Mailbox does not exist' }],
  ['payment_confirmed', { amount: 12500 }],
  ['salon_approved', { salon_name: LONG_SALON }],
  ['config_updated', {}],
  ['user_created', { role: 'relationship_manager', email: LONG_EMAIL }],
  ['booking_cancelled', { booking_number: 'BK-2026-001', salon_name: LONG_SALON, customer_name: LONG_NAME }],
].map(([action, details], i) => ({ id: `act-${i}`, action, details, created_at: ago(i / 10), entity_id: 'convenience_fee', profiles: { full_name: LONG_NAME } }));

const salonOverview = {
  salon: { ...salons[0], rm_profiles: { ...salons[0].rm_profiles, id: 'rm-1' } },
  onboarding: {
    id: 'jr', owner_name: LONG_NAME, owner_email: LONG_EMAIL, documents: salons[0].documents,
    submitted_at: ago(45), reviewed_at: ago(41), rm: { id: 'rm-0', employee_id: 'RM-2026-0000', profiles: { full_name: LONG_NAME } },
  },
  stats: { total_bookings: 45210, completed_bookings: 40125, cancelled_bookings: 2210, booking_value: 123456789, product_orders: 124, product_spend: 12345678 },
  bookings: bookings.map((b) => ({ ...b, customer_name: LONG_NAME })),
  product_orders: orders.map((o) => ({ ...o, product_order_items: o.items })),
  activity,
};

const rmOverview = {
  rm: rms[0],
  salons: salons.slice(0, 8),
  requests: times(8, (i) => ({
    id: `jr-${i}`, business_name: salons[i].business_name, request_type: salons[i].salon_type, city: 'Thiruvananthapuram',
    status: ['approved', 'pending', 'rejected'][i % 3], created_at: ago(50 + i), submitted_at: ago(50 + i),
    reviewed_at: i % 3 === 1 ? null : ago(45 + i), salon_id: i % 3 === 0 ? salons[i].id : null,
  })),
  score_history: times(5, (i) => ({ id: `h-${i}`, action: 'approved', points: i % 4 ? 10 : -5, description: `Salon '${LONG_SALON}' approved and created`, created_at: ago(i) })),
};

const list = (data, extra = {}) => ({ success: true, data, count: data.length, total: 48, ...extra });

/** First match wins, so put specific paths before general ones. */
const ROUTES = [
  [/\/auth\/me$/, { user: { id: 'me', full_name: LONG_NAME, email: LONG_EMAIL, role: 'admin' } }],
  [/\/admin\/stats$/, {
    pending_requests: 12, total_salons: 1284, active_salons: 1103, pending_payment_salons: 61, total_revenue: 12345678,
    this_month_revenue: 1245500, total_rms: 24, today_bookings: 87, total_bookings: 45210, new_users_this_month: 5,
  }],
  [/\/admin\/recent-activity$/, list(activity)],
  [/\/admin\/trends$/, { success: true, data: times(30, (i) => ({
    date: ago(29 - i).slice(0, 10), bookings: 40 + ((i * 37) % 60), new_salons: i % 3, product_orders: i % 5, revenue: 250000 + ((i * 7919) % 900000),
  })) }],
  [/\/admin\/bookings$/, list(bookings)],
  [/\/admin\/vendor-requests$/, list(requests)],
  [/\/admin\/salons$/, list(salons)],
  [/\/admin\/salons\/[^/]+$/, { success: true, data: salonOverview }],
  [/\/admin\/users\/$/, list(users)],
  [/\/admin\/rms$/, list(rms)],
  [/\/admin\/rms\/[^/]+$/, { success: true, data: rmOverview }],
  [/\/admin\/service-categories\/all-subcategories$/, list(subcategories)],
  [/\/subcategories$/, list(subcategories)],
  [/\/admin\/service-categories$/, list(categories)],
  [/\/admin\/config\/available-keys$/, [{ config_key: 'max_bookings_per_day', label: 'Max bookings per day', description: 'x', config_type: 'number' }]],
  [/\/admin\/config$/, [
    config(1, 'convenience_fee_percentage', '10', 'number', 'Percentage convenience fee charged online on every booking.'),
    config(2, 'regular_buyer_registration_fee_amount', '5000', 'number', 'One-time registration fee for business buyers.'),
    config(3, 'rm_score_per_approved_salon', '10', 'number', 'Points an RM earns for each approved salon.'),
    config(4, 'allowed_origins', 'https://www.lubist.com,https://admin.lubist.com,https://staging.lubist.com', 'string', 'Origins'),
    config(5, 'delivery_webhook_secret', 'not-a-real-secret-just-a-long-mock-value-000000', 'string', 'Webhook secret'),
  ]],
  [/\/products\/categories$/, { categories: ['hair-care', 'skin-care', 'tools', 'salon-furniture', 'nail-care', 'fragrance'] }],
  [/\/products\/admin\/all$/, { products, total: 48 }],
  [/\/inventory\/[^/]+\/movements$/, { movements: times(6, (i) => ({ id: i, created_at: ago(i), reason: 'purchase', note: 'Supplier invoice INV-2026-00045', change: 20, balance_after: 120 })) }],
  [/\/product-orders\/[^/]+\/events$/, { events: [{ id: 1, created_at: ago(1), source: 'admin', event: "in_transit", note: 'Handed to courier' }] }],
  [/\/admin\/product-orders\/$/, orders],
  [/\/admin\/coupons$/, coupons],
  [/\/banners\/admin\/all$/, { banners, total: 4 }],
  [/\/shop\/admin\/categories$/, { success: true, categories: shopCategories }],
  [/\/shop\/admin\/collections$/, { success: true, collections: shopCollections }],
  [/\/blog\/admin\/all$/, { posts: times(6, post), total: 48 }],
  [/\/blog\/admin\/[^/]+$/, { post: post(1) }],
  [/\/blog\/tags$/, { tags: ['hair', 'skin', 'bridal'] }],
  [/\/features\/admin\/all$/, { features: [
    { key: 'push_notifications', name: 'Push notifications', status: 'enabled', description: 'Campaigns to customer-app users.', enabled_at: ago(9) },
    { key: 'blog', name: 'Blog', status: 'internal', description: 'Client-managed blog with SEO tools.' },
  ] }],
  [/\/features$/, { success: true, is_internal: true, features: { blog: 'internal', push_notifications: 'enabled' } }],
  [/\/audience\/preview$/, { matched: 12450, reachable: 8400 }],
  [/\/campaigns$/, { campaigns, total: 4 }],
  [/\/careers\/applications$/, { applications: applicants, total: 48 }],
  [/\/partners\/requests$/, { requests: leads, total: 48 }],
];

export const mockResponse = (pathname) => ROUTES.find(([re]) => re.test(pathname))?.[1];

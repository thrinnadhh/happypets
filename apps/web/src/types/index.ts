export type Role = "customer" | "admin" | "superadmin";

export type ProductCategory = "Dog" | "Cat" | "Fish" | "Hamster" | "Rabbit" | "Birds" | "Treats";
export type ProductTypeOption =
  | "Dry Food"
  | "Wet Food (Gravies)"
  | "Biscuits"
  | "Jerkys"
  | "Calcium Bones"
  | "Others";

export type DisplaySection = "Home" | ProductCategory;

export type ProductTag = "recommended" | "trending" | "popular";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  approved: boolean;
  preferredPet?: "dog" | "cat" | "bird";
};

export type ShopLocation = {
  id: string;
  name: string;
  slug: string;
  originLat: number | null;
  originLng: number | null;
  status: "pending" | "active" | "suspended";
};

export type ProductShopInventory = {
  shopId: string;
  shopName: string;
  stockQuantity: number;
  isActive: boolean;
};

export type Product = {
  id: string;
  shopId?: string;
  name: string;
  category: ProductCategory;
  productType: string;
  lifeStage?: string;
  displaySection: DisplaySection;
  position: number;
  tags?: ProductTag[];
  brand: string;
  image: string;
  gallery?: string[];
  description: string;
  quantity: number;
  price: number;
  discount?: number;
  weight: string;
  packetCount: number;
  isSample: boolean;
  createdAt?: string;
  manufactureDate: string;
  expiryDate: string;
  soldCount: number;
  revenue: number;
  rating: number;
  shopInventories?: ProductShopInventory[];
  companyId?: string | null;
  priorityRank?: number;
  targetPetTypes?: string[];
  targetLifeStages?: string[];
  healthTags?: string[];
  feedingKcalPer100g?: number | null;
  feedingNotes?: string | null;
};

export type Banner = {
  id: string;
  imageUrl: string;
  position: number;
};

export type AdminRecord = {
  id: string;
  name: string;
  email: string;
  status: "Approved" | "Active" | "Pending" | "Rejected" | "Revoked";
  leaveDays: number;
  lastLogin: string;
};

export type LoginPayload = {
  email: string;
  password: string;
};

export type SignupRole = "customer" | "admin";

export type SignupPayload = {
  name: string;
  email: string;
  password: string;
  role: SignupRole;
  preferredPet?: "dog" | "cat" | "bird";
};

export type SignupResult = {
  user: User | null;
  requiresEmailVerification: boolean;
  message?: string;
};

export type CartItem = {
  id: string;
  productId: string;
  product: Product;
  quantity: number;
  selected: boolean;
};

export type CouponResult = {
  code: string;
  description: string;
  discountAmount: number;
};

export type DeliveryAddressSuggestion = {
  id: string;
  address: string;
  secondaryText: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
};

export type DeliveryQuote = {
  deliveryQuoteId: string;
  shopId: string;
  normalizedAddress: string;
  destinationLat: number;
  destinationLng: number;
  distanceMeters: number;
  durationSeconds: number;
  deliveryFeeInr: number;
  serviceable: boolean;
  expiresAt: string;
};

export type SavedAddress = {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: string;
  formattedAddress: string;
};

export type AdminDeliveryConfig = {
  shopId: string;
  shopName: string;
  originAddress: string;
  originLat: number | null;
  originLng: number | null;
  baseFeeInr: number;
  includedDistanceKm: number;
  extraPerKmInr: number;
  maxServiceDistanceKm: number;
  isActive: boolean;
};

export type AdminCoupon = {
  id: string;
  code: string;
  description: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  minOrderInr: number;
  maxDiscountInr: number | null;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  createdAt: string;
};

export type CheckoutDetails = {
  address: string;
  city: string;
  pincode: string;
  mobileNumber: string;
  deliveryTime: string;
  deliveryQuoteId: string;
  destinationLat: number;
  destinationLng: number;
};

export type OrderItem = {
  productId: string;
  name: string;
  image: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isSample: boolean;
};

export type OrderRecord = {
  id: string;
  orderNumber: string;
  items: OrderItem[];
  totalPrice: number;
  status: string;
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  address: string;
  mobileNumber: string;
  deliveryTime: string;
  createdAt: string;
};

export type PetSpecies = "dog" | "cat" | "bird" | "rabbit" | "hamster";
export type PetLifeStage = "puppy_kitten" | "adult" | "senior";
export type PetActivityLevel = "low" | "moderate" | "high";

export const PET_SPECIES_OPTIONS: Array<{ value: PetSpecies; label: string; emoji: string }> = [
  { value: "dog", label: "Dog", emoji: "🐶" },
  { value: "cat", label: "Cat", emoji: "🐱" },
  { value: "bird", label: "Bird", emoji: "🦜" },
  { value: "rabbit", label: "Rabbit", emoji: "🐰" },
  { value: "hamster", label: "Hamster", emoji: "🐹" },
];

export const HEALTH_CONCERN_OPTIONS: Array<{ value: string; label: string; emoji: string }> = [
  { value: "tick_flea", label: "Tick & Flea Prevention", emoji: "🛡️" },
  { value: "sensitive_stomach", label: "Sensitive Stomach", emoji: "🥣" },
  { value: "skin_coat", label: "Skin & Coat", emoji: "✨" },
  { value: "immunity", label: "Immunity & Recovery", emoji: "💪" },
  { value: "hydration", label: "Hydration & Urinary", emoji: "💧" },
  { value: "dental", label: "Dental Care", emoji: "🦷" },
  { value: "weight_care", label: "Weight Care", emoji: "⚖️" },
];

export type Company = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  logo_key: string | null;
  description: string | null;
  supported_pet_types: PetSpecies[];
  priority_rank: number;
  is_featured: boolean;
  is_active: boolean;
  product_count?: number;
  matches_pet?: boolean;
  top_products?: Array<{
    id: string;
    name: string;
    brand: string | null;
    price_inr: number;
    discount: number | null;
    images: string[] | null;
    priority_rank: number | null;
    weight?: string | null;
  }>;
};

export type PetProfile = {
  id: string;
  user_id?: string;
  pet_name: string;
  pet_type: PetSpecies;
  breed: string | null;
  age_months: number | null;
  life_stage: PetLifeStage;
  weight_kg: number | null;
  activity_level: PetActivityLevel;
  health_concerns: string[];
  avatar_url: string | null;
  is_active_profile: boolean;
  created_at?: string;
  updated_at?: string;
  is_guest?: boolean;
};

export type FeedingGuideline = {
  id: string;
  pet_type: PetSpecies;
  life_stage: PetLifeStage | "all";
  company_id: string | null;
  product_id: string | null;
  min_weight_kg: number;
  max_weight_kg: number;
  daily_grams_min: number;
  daily_grams_max: number;
  meals_per_day: number;
  hydration_ml_hint: string | null;
  notes: string | null;
  priority_rank: number;
  is_active: boolean;
  company?: { id: string; name: string; slug: string } | null;
  product?: { id: string; name: string } | null;
};

export type HealthGuideSymptom = {
  id: string;
  label: string;
  weight: number;
  is_red_flag: boolean;
};

export type PetHealthGuide = {
  id: string;
  slug: string;
  title: string;
  category:
    | "fever"
    | "ticks_fleas"
    | "digestive"
    | "skin_coat"
    | "ears_eyes"
    | "dehydration"
    | "dental"
    | "other";
  pet_types: PetSpecies[];
  severity_default: "monitor" | "vet_soon" | "urgent_vet";
  normal_baseline: string | null;
  how_to_check_steps: string[];
  symptom_checklist: HealthGuideSymptom[];
  home_care_tips: string[];
  when_to_visit_vet: string[];
  recommended_health_tags: string[];
  priority_rank: number;
  is_active: boolean;
  updated_at?: string;
};

export type CareDocument = {
  id: string;
  title: string;
  doc_type: "pdf" | "written";
  category:
    | "feeding"
    | "fever"
    | "ticks_fleas"
    | "digestive"
    | "skin_coat"
    | "ears_eyes"
    | "dehydration"
    | "general";
  pet_types: PetSpecies[];
  summary: string | null;
  body_content: string | null;
  pdf_url: string | null;
  pdf_key?: string | null;
  pdf_size_bytes: number | null;
  author_name: string;
  verified_whatsapp_phone?: string;
  otp_verified_at?: string;
  accepted_privacy_policy?: boolean;
  accepted_responsibility?: boolean;
  consent_version?: string;
  consent_statement?: string;
  status?: "pending_review" | "published" | "rejected";
  admin_notes?: string | null;
  created_at: string;
};

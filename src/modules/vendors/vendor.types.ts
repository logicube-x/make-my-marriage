export interface VendorListing {
  id: string;
  name: string;
  address: string;
  attributions: { label: string; href: string }[];
  directions: string;
  website: string;
  phone: string;
  rating: number | null;
  count: number | null;
}

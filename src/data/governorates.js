// Egypt's 27 governorates, in a sensible north-to-south / by-region order
// for the checkout dropdown. Used as the fixed set of keys for the
// admin-managed shipping rate table (AdminShipping.jsx) and the
// governorate picker in Checkout.jsx — having a fixed list (instead of
// the old free-text field) is what makes a rate lookup possible at all,
// and it also rules out typos that used to make manual delivery
// coordination harder than it needed to be.
export const GOVERNORATES = [
  'Cairo', 'Giza', 'Qalyubia',
  'Alexandria', 'Beheira', 'Matrouh',
  'Port Said', 'Ismailia', 'Suez', 'North Sinai', 'South Sinai',
  'Dakahlia', 'Sharqia', 'Gharbia', 'Monufia', 'Kafr El Sheikh', 'Damietta',
  'Beni Suef', 'Fayoum', 'Minya', 'Assiut', 'Sohag', 'Qena', 'Luxor', 'Aswan',
  'Red Sea', 'New Valley'
]


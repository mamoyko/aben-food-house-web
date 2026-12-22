import { UtensilsCrossed, CupSoda, IceCreamBowl, Soup, Drumstick, Fish, Salad, Cookie } from "lucide-react";

const TONES = [
  "from-clay-100 to-turmeric-soft text-clay-600",
  "from-leaf-soft to-cream-2 text-leaf",
  "from-turmeric-soft to-clay-50 text-clay-700",
  "from-[#efe6fb] to-cream-2 text-ube",
];

function FoodIcon({ category, name }: { category: string; name: string }) {
  const t = `${category} ${name}`.toLowerCase();
  const props = { className: "size-1/3 opacity-80", strokeWidth: 1.6 };
  if (/(drink|juice|tea|coffee|soda|shake|gulaman|buko)/.test(t)) return <CupSoda {...props} />;
  if (/(dessert|halo|leche|ice|sweet|turon|kakanin)/.test(t)) return <IceCreamBowl {...props} />;
  if (/(soup|sinigang|tinola|bulalo|nilaga|mami|lomi|batchoy)/.test(t)) return <Soup {...props} />;
  if (/(chicken|inasal|pork|adobo|lechon|liempo|sisig|beef|tapa|longganisa)/.test(t)) return <Drumstick {...props} />;
  if (/(fish|bangus|tilapia|seafood|shrimp|hipon|pusit)/.test(t)) return <Fish {...props} />;
  if (/(veg|gulay|salad|pinakbet|laing|ensalada)/.test(t)) return <Salad {...props} />;
  if (/(snack|merienda|bread|pandesal|lumpia)/.test(t)) return <Cookie {...props} />;
  return <UtensilsCrossed {...props} />;
}

/** The dish photo, or a warm illustrated placeholder when there is no photo. */
export default function FoodImage({
  id,
  version,
  name,
  category,
  className = "",
  sizes = "160px",
}: {
  id: number;
  version: number;
  name: string;
  category: string;
  className?: string;
  sizes?: string;
}) {
  if (version > 0) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/api/menu-image/${id}?v=${version}`} alt={name} sizes={sizes} loading="lazy" decoding="async" className={`object-cover ${className}`} />
    );
  }
  const tone = TONES[id % TONES.length];
  return (
    <div aria-hidden className={`grid place-items-center bg-gradient-to-br ${tone} ${className}`}>
      <FoodIcon category={category} name={name} />
    </div>
  );
}

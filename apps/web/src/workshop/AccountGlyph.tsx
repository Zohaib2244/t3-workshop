import {
  AnchorIcon,
  BriefcaseIcon,
  CoffeeIcon,
  FeatherIcon,
  FlameIcon,
  FlaskConicalIcon,
  Gamepad2Icon,
  GemIcon,
  HouseIcon,
  LeafIcon,
  MoonIcon,
  MountainIcon,
  StarIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

/** Plain line icons, drawn in the subscription's own colour. */
export const ACCOUNT_GLYPHS: Record<string, LucideIcon> = {
  coffee: CoffeeIcon,
  moon: MoonIcon,
  flame: FlameIcon,
  zap: ZapIcon,
  leaf: LeafIcon,
  briefcase: BriefcaseIcon,
  home: HouseIcon,
  game: Gamepad2Icon,
  lab: FlaskConicalIcon,
  star: StarIcon,
  gem: GemIcon,
  anchor: AnchorIcon,
  feather: FeatherIcon,
  mountain: MountainIcon,
};

export function AccountGlyph({
  icon,
  className = "size-3.5",
}: {
  icon: string | undefined;
  className?: string;
}) {
  const Glyph = icon ? ACCOUNT_GLYPHS[icon] : undefined;
  return Glyph ? <Glyph className={`${className} shrink-0`} strokeWidth={2} /> : null;
}

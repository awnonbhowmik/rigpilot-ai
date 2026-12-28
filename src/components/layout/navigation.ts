import {
  Bell,
  Boxes,
  CircuitBoard,
  ClipboardList,
  Gauge,
  Monitor,
  Zap,
  TrendingUp,
  GitCompareArrows,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  WandSparkles,
} from "lucide-react";

export const navigation = [
  {
    title: "Workspace",
    links: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "AI Builder", href: "/builder", icon: Sparkles },
      { label: "Build Optimizer", href: "/optimizer", icon: WandSparkles },
      {
        label: "Manual Builder",
        href: "/builder/manual",
        icon: SlidersHorizontal,
      },
      { label: "Hardware Catalog", href: "/catalog", icon: CircuitBoard },
      { label: "Deal Finder", href: "/deals", icon: Tag },
      { label: "Build Comparison", href: "/compare", icon: GitCompareArrows },
      {
        label: "Compatibility Checker",
        href: "/compatibility",
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: "Tracking",
    links: [
      { label: "My Builds", href: "/builds", icon: CircuitBoard },
      { label: "Notifications", href: "/notifications", icon: Bell },
      { label: "My Hardware", href: "/inventory", icon: Boxes },
      { label: "Price Watchlist", href: "/watchlist", icon: Bell },
      { label: "Purchase Tracker", href: "/purchases", icon: ClipboardList },
    ],
  },
  {
    title: "Performance",
    links: [
      { label: "Benchmark Explorer", href: "/benchmarks", icon: Gauge },
      { label: "My Systems", href: "/systems", icon: Monitor },
      { label: "Upgrade Advisor", href: "/upgrade", icon: TrendingUp },
      { label: "Energy and Ownership", href: "/ownership", icon: Zap },
    ],
  },
  {
    title: "Preferences",
    links: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];

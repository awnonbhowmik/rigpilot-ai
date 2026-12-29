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
    title: "Build",
    links: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      {
        label: "Manual Builder",
        href: "/builder/manual",
        icon: SlidersHorizontal,
      },
      { label: "AI Builder", href: "/builder", icon: Sparkles },
      { label: "Build Optimizer", href: "/optimizer", icon: WandSparkles },
      { label: "My Builds", href: "/builds", icon: CircuitBoard },
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Hardware Catalog", href: "/catalog", icon: CircuitBoard },
      {
        label: "Hardware Comparison",
        href: "/catalog/compare",
        icon: GitCompareArrows,
      },
      { label: "Deal Finder", href: "/deals", icon: Tag },
      { label: "Benchmark Explorer", href: "/benchmarks", icon: Gauge },
    ],
  },
  {
    title: "Manage",
    links: [
      { label: "My Hardware", href: "/inventory", icon: Boxes },
      { label: "Purchase Tracker", href: "/purchases", icon: ClipboardList },
      { label: "Price Watchlist", href: "/watchlist", icon: Bell },
      { label: "Notifications", href: "/notifications", icon: Bell },
    ],
  },
  {
    title: "Analyze",
    links: [
      {
        label: "Compatibility Checker",
        href: "/compatibility",
        icon: ShieldCheck,
      },
      { label: "Build Comparison", href: "/compare", icon: GitCompareArrows },
      { label: "My Systems", href: "/systems", icon: Monitor },
      { label: "Upgrade Advisor", href: "/upgrade", icon: TrendingUp },
      { label: "Energy and Ownership", href: "/ownership", icon: Zap },
    ],
  },
  {
    title: "Settings",
    links: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];

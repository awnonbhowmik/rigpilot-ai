"use client";

import { Cell, Pie, PieChart } from "recharts";
import { budgetItems, budgetRemaining } from "@/config/demo";

const data = [
  ...budgetItems,
  { label: "Remaining", cents: budgetRemaining, color: "var(--chart-track)" },
];

export function BudgetChart({ percentage }: { percentage: number }) {
  return (
    <div className="budget-donut" aria-hidden="true">
      <PieChart width={128} height={128}>
        <Pie
          data={data}
          dataKey="cents"
          innerRadius={48}
          outerRadius={59}
          startAngle={90}
          endAngle={-270}
          stroke="none"
          paddingAngle={3}
          cornerRadius={3}
          isAnimationActive={false}
          rootTabIndex={-1}
        >
          {data.map(({ label, color }) => (
            <Cell key={label} fill={color} />
          ))}
        </Pie>
      </PieChart>
      <div className="donut-center">
        <strong>{percentage}%</strong>
        <span>of budget</span>
      </div>
    </div>
  );
}

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ClientScoringBreakdown } from '../../lib/scoring-client'
import { StatusBadge } from '../common/StatusBadge'

interface CategoryBreakdownChartProps {
  breakdown: ClientScoringBreakdown
}

export function CategoryBreakdownChart({ breakdown }: CategoryBreakdownChartProps) {
  const chartData = breakdown.categoryScores.map((cat) => ({
    name: cat.displayName,
    achieved: cat.achieved,
    maxPossible: cat.maxPossible,
    percentage: cat.percentage,
    isActive: cat.isActive,
  }))

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Category-Level Breakdown
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Deterministic points earned across standard evaluation categories (sum = 100 max pts).
          </p>
        </div>
        {breakdown.isSparseJob ? (
          <StatusBadge tone="warning">
            Sparse Job Profile ({breakdown.activeCategories.length}/6 categories)
          </StatusBadge>
        ) : (
          <StatusBadge tone="success">Standard Profile</StatusBadge>
        )}
      </div>

      {breakdown.isSparseJob ? (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200/60">
          <strong>Note:</strong> This job has fewer than 3 active requirement categories or under 60 evaluable weight points. Missing categories contribute 0 points to prevent artificial score inflation.
        </div>
      ) : null}

      {/* Visual Chart */}
      <div className="mt-5 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
            <XAxis
              type="number"
              domain={[0, 30]}
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={{ stroke: '#cbd5e1' }}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 11, fill: '#334155' }}
              axisLine={{ stroke: '#cbd5e1' }}
              width={160}
            />
            <Tooltip
              formatter={(value, name) => [
                `${value} pts`,
                name === 'achieved' ? 'Points Earned' : 'Max Possible',
              ]}
              contentStyle={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '0.5rem',
                fontSize: '12px',
              }}
            />
            <Bar
              dataKey="achieved"
              fill="#2563eb"
              radius={[0, 4, 4, 0]}
              barSize={16}
              name="Points Earned"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Category List Details */}
      <div className="mt-6 space-y-3 divide-y divide-slate-100">
        {breakdown.categoryScores.map((cat) => (
          <div key={cat.category} className="pt-3 first:pt-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800">{cat.displayName}</span>
              <span className="font-semibold text-slate-900">
                {cat.achieved} / {cat.maxPossible} pts ({cat.percentage}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  !cat.isActive
                    ? 'bg-slate-300'
                    : cat.percentage >= 75
                      ? 'bg-emerald-500'
                      : cat.percentage >= 50
                        ? 'bg-blue-500'
                        : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, (cat.achieved / cat.maxPossible) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

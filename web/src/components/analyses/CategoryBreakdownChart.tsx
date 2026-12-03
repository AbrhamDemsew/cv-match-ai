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
    <section className="ds-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="text-base font-semibold text-fg">Category-Level Breakdown</h3>
          <p className="mt-0.5 text-xs text-fg-muted">
            Deterministic points earned across evaluation categories (100 max points).
          </p>
        </div>
        {breakdown.isSparseJob ? (
          <StatusBadge tone="warning" showIcon>
            Sparse Profile ({breakdown.activeCategories.length}/6 categories)
          </StatusBadge>
        ) : (
          <StatusBadge tone="success" showIcon>
            Standard Profile
          </StatusBadge>
        )}
      </div>

      {breakdown.isSparseJob ? (
        <div className="mt-4 rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-soft p-3 text-xs leading-5 text-status-warning">
          <strong>Note:</strong> This role has fewer than 3 active requirement categories or under
          60 evaluable weight points. Missing categories contribute 0 points to avoid score inflation.
        </div>
      ) : null}

      <div className="mt-5 h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--chart-grid)" />
            <XAxis
              type="number"
              domain={[0, 30]}
              tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
              axisLine={{ stroke: 'var(--chart-axis)' }}
              tickLine={{ stroke: 'var(--chart-axis)' }}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--chart-tick-strong)' }}
              axisLine={{ stroke: 'var(--chart-axis)' }}
              tickLine={false}
              width={118}
            />
            <Tooltip
              cursor={{ fill: 'var(--bg-hover)', opacity: 0.45 }}
              formatter={(value, name) => [
                `${value} pts`,
                name === 'achieved' ? 'Points Earned' : 'Max Possible',
              ]}
              contentStyle={{
                backgroundColor: 'var(--chart-tooltip-bg)',
                border: '1px solid var(--chart-tooltip-border)',
                borderRadius: 'var(--radius-control)',
                color: 'var(--text-primary)',
                fontSize: '12px',
                boxShadow: 'var(--shadow-elevated)',
              }}
              labelStyle={{
                color: 'var(--text-secondary)',
                fontWeight: 600,
                marginBottom: '2px',
              }}
              itemStyle={{ color: 'var(--text-primary)' }}
            />
            <Bar
              dataKey="achieved"
              fill="var(--chart-bar)"
              radius={[0, 4, 4, 0]}
              barSize={16}
              name="Points Earned"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-6 space-y-3 divide-y divide-border-subtle border-t border-border-subtle pt-4">
        {breakdown.categoryScores.map((cat) => (
          <div key={cat.category} className="pt-3 first:pt-0">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-fg-secondary">{cat.displayName}</span>
              <span className="ds-tabular font-semibold text-fg">
                {cat.achieved} / {cat.maxPossible} pts ({cat.percentage}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  !cat.isActive
                    ? 'bg-border-control'
                    : cat.percentage >= 75
                      ? 'bg-status-success-solid'
                      : cat.percentage >= 50
                        ? 'bg-accent'
                        : 'bg-status-warning-solid'
                }`}
                style={{ width: `${Math.min(100, (cat.achieved / cat.maxPossible) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

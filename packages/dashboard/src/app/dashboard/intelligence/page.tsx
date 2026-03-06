'use client';

export default function IntelligencePage() {
  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Category Intelligence</h1>
          <p className="text-text-secondary mt-1">
            CISE (Category Intelligence Source Engine) reports and insights
          </p>
        </div>
        <button className="btn btn-primary" disabled>
          <svg
            className="w-5 h-5 mr-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          Build New Pack
        </button>
      </div>

      {/* Empty State */}
      <div className="card text-center py-16">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-accent/10 flex items-center justify-center">
          <svg
            className="w-8 h-8 text-accent"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-semibold mb-2">No intelligence packs yet</h2>
        <p className="text-text-secondary mb-6 max-w-md mx-auto">
          CISE packs contain deep insights about your category including pain points,
          desires, objections, and purchase triggers extracted from real consumer data.
        </p>
        <p className="text-text-muted text-sm">
          Create a brand to automatically build its category intelligence pack
        </p>
      </div>

      {/* Data Sources */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">Data Sources</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { name: 'Product Reviews', icon: '⭐', count: '50K+' },
            { name: 'Forum Discussions', icon: '💬', count: '25K+' },
            { name: 'Social Media', icon: '📱', count: '100K+' },
            { name: 'Survey Data', icon: '📊', count: '10K+' },
          ].map((source) => (
            <div key={source.name} className="card text-center">
              <span className="text-2xl mb-2 block">{source.icon}</span>
              <p className="font-medium text-sm">{source.name}</p>
              <p className="text-text-muted text-xs">{source.count} data points</p>
            </div>
          ))}
        </div>
      </div>

      {/* Demographics Coverage */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">Demographics Coverage</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card">
            <h3 className="font-medium mb-2 flex items-center">
              <span className="w-2 h-2 rounded-full bg-success mr-2" />
              HCES Data
            </h3>
            <p className="text-text-secondary text-sm">
              Household Consumer Expenditure Survey data for spending patterns
              across states and NCCS classes.
            </p>
          </div>
          <div className="card">
            <h3 className="font-medium mb-2 flex items-center">
              <span className="w-2 h-2 rounded-full bg-warning mr-2" />
              Telecom Metrics
            </h3>
            <p className="text-text-secondary text-sm">
              TRAI data on internet penetration, 5G adoption, and data usage
              by telecom circle.
            </p>
          </div>
          <div className="card">
            <h3 className="font-medium mb-2 flex items-center">
              <span className="w-2 h-2 rounded-full bg-primary mr-2" />
              RBI Confidence Index
            </h3>
            <p className="text-text-secondary text-sm">
              Consumer confidence and spending intent data from RBI surveys.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

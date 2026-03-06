'use client';

export default function StrategyPage() {
  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Strategy Sessions</h1>
          <p className="text-text-secondary mt-1">
            Create and manage AI-powered strategy sessions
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
              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
            />
          </svg>
          New Session
        </button>
      </div>

      {/* Empty State */}
      <div className="card text-center py-16">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-secondary/10 flex items-center justify-center">
          <svg
            className="w-8 h-8 text-secondary"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-semibold mb-2">No strategy sessions yet</h2>
        <p className="text-text-secondary mb-6 max-w-md mx-auto">
          Strategy sessions use AI to generate creative angles, formats, and
          personas based on your brand's category intelligence pack.
        </p>
        <p className="text-text-muted text-sm">
          Create a brand first to start running strategy sessions
        </p>
      </div>

      {/* How it works */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">How Strategy Sessions Work</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="card">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <span className="text-primary font-bold">1</span>
            </div>
            <h3 className="font-semibold mb-2">Build CISE Pack</h3>
            <p className="text-text-secondary text-sm">
              We analyze thousands of data points from reviews, forums, and social
              media to understand your category.
            </p>
          </div>
          <div className="card">
            <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center mb-4">
              <span className="text-secondary font-bold">2</span>
            </div>
            <h3 className="font-semibold mb-2">Generate Angles</h3>
            <p className="text-text-secondary text-sm">
              AI generates creative angles based on pain points, desires, and
              triggers discovered in your category.
            </p>
          </div>
          <div className="card">
            <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center mb-4">
              <span className="text-accent font-bold">3</span>
            </div>
            <h3 className="font-semibold mb-2">Jury Scoring</h3>
            <p className="text-text-secondary text-sm">
              A synthetic jury of personas scores each angle-format combination
              to predict performance.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

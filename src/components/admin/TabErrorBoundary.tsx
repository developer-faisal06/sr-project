import React from 'react';

// Error boundary for admin tab content. Without one, a render crash inside
// any tab component unmounts the whole dashboard tree (React removes the
// failed subtree), which reads as "the tab never loads / stale content".
// With it, a failure shows a visible error panel for that tab only, and
// switching tabs (the parent keys this boundary by tab id) resets it.
export default class TabErrorBoundary extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { error };
  }

  componentDidCatch(error: any, info: any) {
    console.error('Admin tab failed to render:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="bg-[#071738] border border-red-500/40 rounded-2xl p-6 space-y-2">
          <p className="text-red-300 font-black text-sm">
            This section failed to load{this.props.tabName ? ` — ${this.props.tabName}` : ''}.
          </p>
          <p className="text-slate-400 text-xs">{String(this.state.error?.message || this.state.error)}</p>
          <p className="text-slate-400 text-xs">Pick another section from the menu, or reload the page. No data was changed.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

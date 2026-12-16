import { Component } from 'react';
import { currentStrings } from '../i18n.jsx';
import { reportError } from '../stats.js';

// Without this, an error while drawing makes React drop the whole page and
// leaves the user a blank panel. Sits outside LangProvider so it covers that
// too, and so looks up its own two strings.
export default class CrashGuard extends Component {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error) {
    reportError('render', error);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    const L = currentStrings();
    // Plain elements: a shared component could be what broke.
    return (
      <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-4 bg-paper text-ink font-sans px-6 text-center">
        <p className="font-bold text-[15px]">{L.crashT}</p>
        <button
          onClick={() => window.location.reload()}
          className="font-bold text-[13px] h-9 px-4 rounded-full bg-brand text-on-brand hover:bg-brand-deep"
        >
          {L.crashBtn}
        </button>
      </div>
    );
  }
}

import {Component, ReactNode} from 'react'; import {createRoot} from 'react-dom/client'; import App from './App'; import './styles.css';
class Boundary extends Component<{children: ReactNode}, {err?: Error}> {
  state: {err?: Error} = {};
  static getDerivedStateFromError(err: Error) { return {err}; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div style={{padding: 32, font: '15px system-ui', maxWidth: 560}}>
      <h2>Er ging iets mis</h2><p>{String(this.state.err.message)}</p>
      <p>Je gegevens zijn niet verwijderd. Probeer de pagina te herladen. Helpt dat niet, download dan eerst een back-up en wis daarna de opgeslagen gegevens.</p>
      <button onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([localStorage.getItem('stamboom-v1') || '{}'], {type: 'application/json'})); a.download = 'stamboom-backup.json'; a.click(); }}>Download back-up</button>{' '}
      <button onClick={() => { localStorage.removeItem('stamboom-v1'); location.reload(); }}>Wis opgeslagen gegevens</button></div>;
  }
}
createRoot(document.getElementById('root')!).render(<Boundary><App/></Boundary>);

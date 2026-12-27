type LegalPageProps = {
  missing?: boolean
}

export function LegalPage({ missing = false }: LegalPageProps) {
  return (
    <main className="home-screen legal-page">
      <p className="eyebrow">{missing ? 'Page not found' : 'Knightline'}</p>
      <h1>{missing ? 'That page is not here' : 'Licences and attribution'}</h1>
      {missing ? <p>The game, live rooms, and saved history are on the home page.</p> : null}
      <p>
        <a href="/">Back to Knightline</a>
      </p>

      <section className="home-card">
        <h2>Stockfish</h2>
        <p>
          Knightline runs Stockfish 19 lite in the browser. Stockfish is copyright the Stockfish developers and
          contributors, and it is licensed under the GNU General Public License version 3.
        </p>
        <p>
          Source and licence:{' '}
          <a href="https://github.com/official-stockfish/Stockfish" rel="noreferrer">
            github.com/official-stockfish/Stockfish
          </a>
          . The browser build is served from this site as static worker files. The corresponding source is the Stockfish
          project linked above.
        </p>
        <p>
          GPL-3.0:{' '}
          <a href="https://www.gnu.org/licenses/gpl-3.0.html" rel="noreferrer">
            gnu.org/licenses/gpl-3.0.html
          </a>
        </p>
      </section>

      <section className="home-card">
        <h2>Piece sets</h2>
        <p>
          The classic, line, bold, and flat piece sets are original Knightline artwork. They may be shown as part of this
          app.
        </p>
        <p>
          The Traditional set is the Staunton artwork by Colin M.L. Burnett, used under the BSD licence. Source:{' '}
          <a href="https://commons.wikimedia.org/wiki/User:Cburnett" rel="noreferrer">
            Wikimedia Commons, Cburnett
          </a>
          .
        </p>
      </section>

      <section className="home-card">
        <h2>Boards and 3D scenes</h2>
        <p>The flat board textures are original Knightline artwork.</p>
        <p>
          Day Marble uses the Poly Haven chess set by Riley Queen and the Qwantani Noon sky, both CC0, plus ambientCG
          marble maps under CC0. Green Jade recolours those same CC0 marble maps. Ebony and Ivory and Crystal use scenes
          made for Knightline.
        </p>
      </section>
    </main>
  )
}

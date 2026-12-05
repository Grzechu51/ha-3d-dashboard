import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

parser = argparse.ArgumentParser()
parser.add_argument('--project', type=Path)
parser.add_argument('--port', type=int, default=8766)
parser.add_argument('--frontend', type=Path)
args = parser.parse_args()
repo = Path(__file__).resolve().parents[2]
output = repo / 'dist' / 'ha3d-v2-poc'
web = output / 'web'
frontend = (args.frontend or repo / 'custom_components/ha_3d_dashboard/frontend').resolve()
output.mkdir(parents=True, exist_ok=True)
project_bytes = args.project.read_bytes() if args.project else None


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/input/project.json':
            if project_bytes is None:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(project_bytes)
            return
        if path in ('/scene.glb', '/manifest.json'):
            self.path = '/output/' + path[1:]
        super().do_GET()

    def translate_path(self, path):
        clean = unquote(path.split('?', 1)[0])
        if clean.startswith('/ha3d_static_build/'):
            parts = clean.split('/', 3)
            if len(parts) == 4:
                clean = '/' + parts[3]
        if clean == '/preview.html':
            return str(repo / 'tools/ha3d-v2-poc/preview.html')
        if clean in ('/ha3d-v2-preview.js', '/ha3d-panel.js', '/ha3d-panel.css', '/ha3d-scene-compiler.js', '/ha3d-scene-compiler.html'):
            return str(frontend / clean[1:])
        if clean == '/ha3d_static/ha3d-panel.css':
            return str(frontend / 'ha3d-panel.css')
        material = frontend / 'material' if (frontend / 'material').is_dir() else repo / 'apps/editor/public/material'
        icons = frontend / 'icons' if (frontend / 'icons').is_dir() else repo / 'apps/editor/public/icons'
        for prefix, folder in [('/output/', output), ('/ha3d_static/ha3d-assets/', frontend / 'ha3d-assets'), ('/ha3d-assets/', repo / 'apps/editor/public/ha3d-assets'), ('/ha3d_static/material/', material), ('/ha3d_static/icons/', icons), ('/material/', repo / 'apps/editor/public/material'), ('/items/', repo / 'apps/editor/public/items'), ('/icons/', repo / 'apps/editor/public/icons')]:
            if clean.startswith(prefix):
                target = (folder / clean[len(prefix):]).resolve()
                if not target.is_relative_to(folder.resolve()):
                    return str(web / 'missing')
                return str(target)
        return super().translate_path(path)

    def do_PUT(self):
        if self.path not in ('/output/scene.glb', '/output/manifest.json', '/output/evidence.json', '/output/suite-playcanvas.json', '/output/suite-three.json', '/output/supplement-playcanvas.json', '/output/supplement-three.json', '/output/bake-playcanvas.json', '/output/v2-preview.json', '/output/stylized-preview.json', '/output/lighting-polish.json'):
            self.send_error(404)
            return
        length = int(self.headers.get('Content-Length', 0))
        if length <= 0 or length > 256 * 1024 * 1024:
            self.send_error(413)
            return
        (output / self.path.rsplit('/', 1)[1]).write_bytes(self.rfile.read(length))
        self.send_response(204)
        self.end_headers()


server = ThreadingHTTPServer(('127.0.0.1', args.port), functools.partial(Handler, directory=str(web)))
print(f'HA3D POC: http://127.0.0.1:{server.server_port}/compiler.html', flush=True)
server.serve_forever()

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    // manualChunks faz o Vite listar os chunks de documentação como modulepreload
    // do index.html — o que baixaria vários MB em TODA visita. Filtramos: eles
    // continuam sendo importados sob demanda em /documentacao, só perdem o preload.
    modulePreload: {
      resolveDependencies: (_arquivo, deps) => deps.filter((d) => !d.includes('assets/docs/')),
    },
    rollupOptions: {
      output: {
        // Tudo que só existe para renderizar documentação vai para assets/docs/,
        // carregado sob demanda e ignorado pelo precache (ver globIgnores acima).
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(mermaid|@mermaid-js|cytoscape|katex|dagre|dagre-d3-es|d3|d3-[a-z-]+|delaunator|robust-predicates|internmap|elkjs|khroma|langium|roughjs|points-on-[a-z]+|path-data-parser|ts-dedent|dompurify|marked|cose-base|layout-base|@braintree)\//.test(id)) {
            return 'docs-diagramas';
          }
          if (/node_modules\/(react-markdown|remark-[a-z]+|micromark[a-z-]*|mdast-[a-z-]+|unist-[a-z-]+|unified|vfile[a-z-]*|hast-[a-z-]+|property-information|space-separated-tokens|comma-separated-tokens|bail|trough|decode-named-character-reference|character-entities[a-z-]*|html-url-attributes|is-plain-obj|devlop|estree-util-[a-z-]+|zwitch|longest-streak|ccount|markdown-table|escape-string-regexp|extend|trim-lines|style-to-[a-z-]+|@types\/[a-z-]+)\//.test(id)) {
            return 'docs-markdown';
          }
          return undefined;
        },
        // Chunks que só existem para /documentacao ficam em assets/docs/ para
        // casar com o globIgnores do service worker acima.
        chunkFileNames: (chunk) => {
          const SO_DOCUMENTACAO = [
            'NavegacaoExplorer', 'BibliotecaDocs', 'MarkdownDoc', 'MermaidDiagram',
            'navegacao', 'design', 'navegacao.graph', 'manifest',
          ];
          const ehDocs = chunk.name?.startsWith('docs-') || SO_DOCUMENTACAO.includes(chunk.name);
          return ehDocs ? 'assets/docs/[name]-[hash].js' : 'assets/[name]-[hash].js';
        },
      },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
  },
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // A documentação (mermaid, cytoscape, katex, react-markdown) só é usada em
        // /documentacao e pesa alguns MB. Fica fora do precache do service worker:
        // o app instalado não deve baixar isso. Ver build.rollupOptions abaixo.
        globIgnores: ['**/assets/docs/**'],
      },
      includeAssets: ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'FarmaConsulta – Orientação Farmacêutica Online',
        short_name: 'FarmaConsulta',
        description: 'Conectando pacientes a farmacêuticos clínicos para orientações de saúde.',
        theme_color: '#3B9FE0',
        background_color: '#FFFFFF',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        lang: 'pt-BR',
        related_applications: [
          {
            platform: 'webapp',
            url: 'https://telefarmacia-app.vercel.app/manifest.webmanifest',
          },
        ],
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})

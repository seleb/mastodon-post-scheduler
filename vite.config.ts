import visualizer from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';
import { plugin as mdPlugin, Mode } from 'vite-plugin-markdown';

export default defineConfig(({ command }) => ({
	root: 'src',
	base: './',
	build: {
		outDir: '../docs',
		emptyOutDir: true,
		rollupOptions: command === 'build' && {
			plugins: [visualizer({ open: true })],
		},
	},
	plugins: [
		mdPlugin({
			mode: Mode.HTML,
		}),
	],
}));

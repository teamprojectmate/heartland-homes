const plugin = require('@nestjs/swagger/plugin');
const { compilerOptions } = require('../nest-cli.json');

// The tests are not built by Nest, so its plugin runs here, only when the real build has it too
const isOn = compilerOptions.plugins.includes('@nestjs/swagger');

module.exports = {
	name: 'swagger-plugin',
	// Jest keeps the built files by this number
	version: isOn ? 1 : 0,
	factory: ({ program }) => (isOn ? plugin.before({}, program) : () => (file) => file),
};

module.exports = function ({ config }) {
	return {
		...config,
		plugins: [
			...(config.plugins ?? []),
			'@espresso-notify/react-native',
			'expo-localization',
			'expo-secure-store',
		],
		name: 'Shop',
	};
};

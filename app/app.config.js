// app.json es la versión que se descarga de GitHub. La de Google Play (scripts/compilar.sh play) se actualiza sola
// desde la tienda: Play no permite que una app instale APK por su cuenta.
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_TIENDA === 'play') {
    const instalar = 'android.permission.REQUEST_INSTALL_PACKAGES';
    config.android.permissions = config.android.permissions.filter((p) => p !== instalar);
    config.android.blockedPermissions = [...config.android.blockedPermissions, instalar];
  }
  return config;
};

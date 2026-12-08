# APK de Macsa Tickets

Esta carpeta se publica por la API en `http://<servidor>:3000/apk/`.

Copie aqui el APK compilado:

```powershell
cd C:\Users\mayte\Documents\ProyectoGrupoMacsa
flutter build apk --release --dart-define=API_URL=http://<IP_SERVIDOR>:3000
Copy-Item build\app\outputs\flutter-apk\app-release.apk `
  C:\Users\mayte\Documents\ApiGrupoMacsa\apk\MacsaTickets-v1.0.0.apk -Force
```

Los archivos `*.apk` estan en `.gitignore` por su tamano; se distribuyen
directamente desde el servidor.

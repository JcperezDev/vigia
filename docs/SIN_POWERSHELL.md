# Vigia sin PowerShell

Vigia ya no lanza PowerShell en ningún sitio. Antes lo usaba en tres:

| Dónde | Antes | Ahora |
|---|---|---|
| Apps: leer la lista de apps de Windows | `Get-AppxPackage` y `Get-AppxProvisionedPackage` | `PackageManager.FindPackages`, `FindPackagesForUser` y `FindProvisionedPackages` (`Windows.Management.Deployment`) |
| Apps: quitar o desaprovisionar | `Remove-AppxPackage` y `Remove-AppxProvisionedPackage` | `RemovePackageAsync` y `DeprovisionPackageForAllUsersAsync`, con tiempo máximo y una comprobación después |
| Apps y Copias de seguridad: volver a poner una app | `Add-AppxPackage -Register` | `RegisterPackageAsync` con el `AppxManifest.xml` del paquete que sigue en Windows |
| Limpieza: Optimización de distribución | `Delete-DeliveryOptimizationCache` | El limpiador que Windows registra en `VolumeCaches\Delivery Optimization Files`, por COM (`IEmptyVolumeCache`) |

«No removible» se decide con la misma función de Windows que usa su propia columna `NonRemovable`
(`IsPackageFamilyInUninstallBlocklist`, de `appxalluserstore.dll`). Además, Vigia nunca quita un paquete firmado por el sistema.

## Coste

- `Vigia.csproj` apunta a `net10.0-windows10.0.19041.0` para poder usar el gestor de paquetes de Windows.
- La carpeta compilada pasa de 158 MB a 182 MB (+24 MB, sobre todo `Microsoft.Windows.SDK.NET.dll`).

## Verificado

- Lectura nueva frente a la antigua de PowerShell en este PC, sin administrador: 77 paquetes en las dos y los mismos campos en los 77
  (nombre, versión, arquitectura, editor, firma, framework, no removible, recurso, bundle, estado, ruta, dependencias, tuyo, otros usuarios).
- Autotest: 1087 OK, 0 FAIL. Incluye una prueba que lee las cadenas del propio `Vigia.exe` y falla si aparece cualquier orden
  de PowerShell. Con el código anterior falla, porque esas órdenes estaban dentro.
- Vista Apps (`ui-apps-test`) con el ejecutable nuevo: 65 OK, 0 FAIL.

## Sin probar

- Lectura con administrador (todos los usuarios y aprovisionadas): el código existe, pero la prueba fue sin UAC.
- Quitar, desaprovisionar o volver a registrar una app real: no se ha quitado ninguna. Solo se probó con nombres que no existen
  (dice «ya no estaba» o falla; nunca dice «hecho»).
- Limpieza real de Optimización de distribución: no se ha ejecutado. Solo se comprobó que Windows tiene registrado el limpiador.

## Prueba real en la VM de pruebas (VigiaLab, Windows 10.0.26300, usuario administrador)

Hecha con el ejecutable de Dev copiado a la VM, con un checkpoint antes. Al final se volvió al checkpoint y se borró.

| Prueba | Resultado |
|---|---|
| Lista de apps con administrador (incluye otros usuarios y aprovisionadas) frente al guion de PowerShell de antes | 112 paquetes y 47 aprovisionadas en las dos; 0 diferencias campo a campo; 90 paquetes con otros usuarios |
| Quitar El Tiempo de tu usuario (modo Personalizado) | Quitada (usuario 0, aprovisionada 1) |
| Volver a ponerla desde el historial (registro con su manifiesto) | Vuelve (usuario 1): «El Tiempo volvió a tu usuario. Sus datos de antes no vuelven.» |
| Quitar El Tiempo de tu usuario y de los usuarios nuevos (modo Avanzado) | Quitada (usuario 0, aprovisionada 0) |
| Modo Personalizado pidiendo quitar el aprovisionamiento | Rechazado por el plan: «solo se puede en modo Avanzado» (correcto) |
| Caché de Optimización de distribución con el limpiador de Windows | De 10 058 936 214 bytes (68 archivos) a 1 945 050 251 bytes (14 archivos); lo que queda lo decide Windows |

### Fallo encontrado y arreglado

El limpiador de la caché **no limpiaba nada**: el aviso de progreso que se le pasa a Windows estaba declarado dentro de una
clase interna y .NET lo rechazaba («The specified type must be visible from COM», 0x80070057). Cleanup solo miraba `Ok`, así
que salía «0 liberado». Ahora el aviso es un tipo público de primer nivel (`DoCacheProgress`). Prueba nueva en el autotest
(«el aviso de progreso se le puede pasar a Windows por COM»): pasa con el arreglo y falla si el tipo deja de ser público (control hecho).

También: si Windows Update está trabajando, Limpieza aparta sus descargas, la caché y los componentes (como antes), pero ahora
lo cuenta como «saltado» en vez de devolver un «0 liberado» callado.

Para estas pruebas hay dos órdenes nuevas que solo funcionan en la VM (`VIGIA_LAB=1` y Hyper-V; en tu PC devuelven 3 sin
cambiar nada): `--lab clean <ids>` (lo mismo que «Limpiar») y `--lab docache scan|purge` (el limpiador a pelo, con su motivo).

Herramienta del laboratorio, fuera de Vigia: la VM se maneja desde el PC con PowerShell Direct (Hyper-V), y el recuento de apps
de control dentro de la VM usa `Get-AppxPackage`. Vigia en sí no usa PowerShell.

Sin probar en tu PC: Vigia no ha quitado apps ni vaciado la caché en tu equipo.

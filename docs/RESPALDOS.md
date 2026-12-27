# Respaldos y recuperacion

GitHub Actions ejecuta la copia diaria a las 03:17 de Argentina cuando la variable
`PRODUCTION_BACKUP_ENABLED` esta en `true`. El workflow tambien puede ejecutarse
manualmente para verificar la configuracion antes de habilitar la programacion.

## Configuracion

En GitHub, configura los siguientes secretos del repositorio:

- `BACKUP_DB_URL`: conexion PostgreSQL de Supabase con TLS, usando la conexion
  directa o el pooler en modo sesion. Conserva el usuario con los permisos
  necesarios para exportar los esquemas y datos que requiere la restauracion.
- `BACKUP_STORAGE_ACCESS_KEY` y `BACKUP_STORAGE_SECRET_KEY`: credenciales S3 de
  Storage del proyecto. Restringi su uso a este trabajo y rotalas si se exponen.

Configura las variables `BACKUP_STORAGE_ENDPOINT` y `BACKUP_STORAGE_REGION` con
los valores del panel de Storage de Supabase. Genera una identidad con
`age-keygen` desde un entorno de confianza. Configura solo su clave publica
`age1...` como `BACKUP_AGE_RECIPIENT` y guarda la identidad privada en un
gestor de secretos separado. Verifica que puedas recuperarla antes de activar
el cron. Los artefactos cifrados se retienen 30 dias. En este repositorio publico,
el archivo cifrado puede descargarse con acceso de lectura, por lo que la
confidencialidad depende de mantener la identidad privada fuera de GitHub.

## Simulacro

1. Ejecuta el workflow manualmente y descarga el archivo `cerca-liceo.tar.gz.age`.
2. En un equipo de confianza, crea un directorio de trabajo privado y ejecuta
   `age -d -i /ruta/privada/identidad.txt cerca-liceo.tar.gz.age | tar -xz`.
   Ejecuta `sha256sum -c SHA256SUMS` desde el directorio extraido.
3. Arranca una instancia nueva de Supabase local, verifica que el host sea
   `127.0.0.1` y segui el orden de roles, esquema y datos de la guia oficial.
   Usa `psql -X -v ON_ERROR_STOP=1 --single-transaction` y el DSN de esa
   instancia. Importa los archivos de `photos/` mediante la API S3 de Storage
   del entorno de prueba manteniendo las rutas relativas.
4. Comprueba conteos de perfiles, comercios, ofertas y fotos. Prueba el inicio
   con el catalogo restaurado y revisa que una ficha muestre su imagen.
   Verifica RLS y permisos de visitante, comerciante y administrador antes
   de conectar la web. Una instancia nueva puede traer permisos por defecto
   que no coinciden con produccion. Comprueba que `anon` y `authenticated`
   no puedan leer `businesses.admin_notes` directamente. Si los permisos
   difieren, revisa y aplica `supabase/public-read-grants.sql` en el destino
   de prueba y repite la comprobacion. Verifica tambien el acceso de Auth y
   que Storage sirva una imagen recuperada.
5. Registra la fecha, el resultado y el tiempo del simulacro sin incluir datos
   personales. Activa `PRODUCTION_BACKUP_ENABLED=true` despues de esta prueba.

La base y Storage se copian en pasos separados, por lo que una foto modificada
durante el trabajo puede corresponder al siguiente respaldo. El objetivo
inicial de perdida maxima es un dia cuando las corridas diarias son exitosas.
Los ajustes de Auth, las variables de Edge Functions y la configuracion de
Cloudflare se recuperan por separado. No uses el simulacro sobre produccion.

- [Backup y restauracion con Supabase CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Compatibilidad S3 de Supabase Storage](https://supabase.com/docs/guides/storage/s3/compatibility)

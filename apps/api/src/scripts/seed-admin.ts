import { getEnv } from '../env.js';
import { createSupabaseAdmin } from '../supabase.js';

async function seedAdmin(): Promise<void> {
  const env = getEnv();
  const email = process.env.ADMIN_EMAIL || env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD || env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error(
      'Error: ADMIN_EMAIL y ADMIN_PASSWORD son requeridos para ejecutar el seed de administrador.'
    );
    process.exit(1);
  }

  const supabaseAdmin = createSupabaseAdmin(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  console.log(`Verificando existencia del usuario administrador: ${email}`);

  // Listar usuarios existentes para buscar por email
  const { data: usersData, error: listError } = await supabaseAdmin.auth.admin.listUsers();

  if (listError) {
    console.error('Error al consultar usuarios de Auth:', listError.message);
    process.exit(1);
  }

  const existingUser = usersData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (existingUser) {
    console.log(
      `Usuario existente encontrado (ID: ${existingUser.id}). Actualizando credenciales...`
    );
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
      password,
      email_confirm: true,
      app_metadata: {
        ...(existingUser.app_metadata || {}),
        role: 'admin',
        must_change_password: false,
      },
    });

    if (updateError) {
      console.error('Error al actualizar administrador:', updateError.message);
      process.exit(1);
    }

    console.log('Usuario administrador actualizado exitosamente.');
  } else {
    console.log('Creando nuevo usuario administrador...');
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: {
        role: 'admin',
        must_change_password: false,
      },
    });

    if (createError) {
      console.error('Error al crear administrador:', createError.message);
      process.exit(1);
    }

    console.log(`Usuario administrador creado exitosamente con ID: ${created.user?.id}`);
  }
}

seedAdmin().catch((err) => {
  console.error('Error inesperado durante seed:admin:', err);
  process.exit(1);
});

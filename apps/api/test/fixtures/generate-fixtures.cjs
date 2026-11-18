/* eslint-disable */
const ExcelJS = require('exceljs');
const path = require('path');

const SYNTHETIC_NAMES = [
  'Carlos Alberto Mendoza',
  'María Fernanda González',
  'Juan Pablo Morales',
  'Ana Sofía Herrera',
  'Diego Alejandro Castillo',
  'Valentina Torres Rojas',
  'Mateo Sebastián Peña',
  'Camila Isabel Vargas',
  'Lucas Daniel Ortiz',
  'Mariana Lucía Silva',
  'Emiliano José Castro',
  'Jimena Guadalupe Ramos',
  'Nicolás Andrés Fuentes',
  'Valeria Estefanía Flores',
  'Santiago Gabriel Cruz',
  'Regina Monserrat Navarro',
  'Leonardo Javier Reyes',
  'Renata Paulina Medina',
  'Daniel Eduardo Domínguez',
  'Ximena Alejandra Cortés',
  'Rodrigo Arturo Guzmán',
  'Natalia Daniela Vega',
  'Alejandro David Paredes',
  'Daniela Michelle Cabrera',
  'Gabriel Antonio Núñez',
  'Victoria Alexandra Delgado',
  'Manuel Esteban Lara',
  'Andrea Carolina Soto',
  'Fernando Isaac Guerrero',
  'Paula Jimena Carrasco',
  'Adrián Rodrigo Sandoval',
  'Elena Beatriz Miranda',
];

async function createValid32Fixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Año', key: 'ano' },
    { header: 'Carrera', key: 'carrera' },
    { header: 'Telefono', key: 'telefono' },
    { header: 'Correo', key: 'correo' },
    { header: 'Carnet', key: 'carnet' },
    { header: 'Equipo', key: 'equipo' },
  ];

  SYNTHETIC_NAMES.forEach((name, idx) => {
    // 11 in team 1, 11 in team 2, 10 in team 3
    const team = idx < 11 ? 1 : idx < 22 ? 2 : 3;
    const carnetNum = 20240001 + idx;
    ws.addRow({
      nombre: name,
      ano: '2026',
      carrera: idx % 2 === 0 ? 'Ingeniería Mecánica' : 'Ingeniería Eléctrica',
      telefono: 55500000 + idx,
      correo: `estudiante${carnetNum}@universidad.edu`,
      carnet: carnetNum,
      equipo: team,
    });
  });

  await wb.xlsx.writeFile(filePath);
}

async function createMissingCarnetFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Año', key: 'ano' },
    { header: 'Carrera', key: 'carrera' },
    { header: 'Telefono', key: 'telefono' },
    { header: 'Correo', key: 'correo' },
    { header: 'Equipo', key: 'equipo' },
  ];

  ws.addRow({
    nombre: 'Juan Pérez',
    ano: '2026',
    carrera: 'Ingeniería',
    telefono: 55512345,
    correo: 'juan@test.com',
    equipo: 1,
  });

  await wb.xlsx.writeFile(filePath);
}

async function createMissingRequiredColumnsFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Año', key: 'ano' },
    { header: 'Carrera', key: 'carrera' },
    { header: 'Telefono', key: 'telefono' },
    { header: 'Correo', key: 'correo' },
  ];

  ws.addRow({
    ano: '2026',
    carrera: 'Ingeniería',
    telefono: 55512345,
    correo: 'juan@test.com',
  });

  await wb.xlsx.writeFile(filePath);
}

async function createDuplicateCarnetFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Carnet', key: 'carnet' },
    { header: 'Equipo', key: 'equipo' },
  ];

  ws.addRow({ nombre: 'Juan Pérez', carnet: 20240001, equipo: 1 });
  ws.addRow({ nombre: 'Ana Gómez', carnet: 20240002, equipo: 1 });
  ws.addRow({ nombre: 'Juan Duplicado', carnet: 20240001, equipo: 2 }); // Duplicate!

  await wb.xlsx.writeFile(filePath);
}

async function createInvalidCarnetFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Carnet', key: 'carnet' },
    { header: 'Equipo', key: 'equipo' },
  ];

  ws.addRow({ nombre: 'Juan Pérez', carnet: '12345', equipo: 1 }); // Too short
  ws.addRow({ nombre: 'Ana Gómez', carnet: 'ABC12345', equipo: 1 }); // Non-numeric

  await wb.xlsx.writeFile(filePath);
}

async function createEmptyTeamFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Carnet', key: 'carnet' },
    { header: 'Equipo', key: 'equipo' },
  ];

  ws.addRow({ nombre: 'Juan Pérez', carnet: 20240001, equipo: '' }); // Empty team

  await wb.xlsx.writeFile(filePath);
}

async function createSpacesInNamesFixture(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hoja1');

  ws.columns = [
    { header: 'Nombre', key: 'nombre' },
    { header: 'Carnet', key: 'carnet' },
    { header: 'Equipo', key: 'equipo' },
  ];

  ws.addRow({
    nombre: '   Ana    María    García   López   ',
    carnet: ' 20240001 ',
    equipo: ' 1 ',
  });

  await wb.xlsx.writeFile(filePath);
}

async function main() {
  await createValid32Fixture(path.join(__dirname, 'valid_32_participants.xlsx'));
  await createMissingCarnetFixture(path.join(__dirname, 'missing_carnet_column.xlsx'));
  await createMissingRequiredColumnsFixture(path.join(__dirname, 'missing_required_columns.xlsx'));
  await createDuplicateCarnetFixture(path.join(__dirname, 'duplicate_carnet.xlsx'));
  await createInvalidCarnetFixture(path.join(__dirname, 'invalid_carnet.xlsx'));
  await createEmptyTeamFixture(path.join(__dirname, 'empty_team.xlsx'));
  await createSpacesInNamesFixture(path.join(__dirname, 'spaces_in_names.xlsx'));
  console.log('All fixtures created successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

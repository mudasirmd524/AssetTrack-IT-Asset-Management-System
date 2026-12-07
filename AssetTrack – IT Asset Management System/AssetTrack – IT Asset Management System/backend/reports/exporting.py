from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile

from django.http import HttpResponse


def _text(value):
    if value is None:
        return ''
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return str(value)


def _column_name(index):
    name = ''
    while index:
        index, remainder = divmod(index - 1, 26)
        name = chr(65 + remainder) + name
    return name


def _xlsx_content(rows, columns):
    namespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    package_namespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    ET.register_namespace('', namespace)
    ET.register_namespace('r', package_namespace)

    worksheet = ET.Element(f'{{{namespace}}}worksheet')
    sheet_data = ET.SubElement(worksheet, f'{{{namespace}}}sheetData')
    table_rows = [[(None, label) for _, label in columns]]
    table_rows.extend([
        [(key, row.get(key)) for key, _ in columns]
        for row in rows
    ])

    for row_number, values in enumerate(table_rows, start=1):
        row_element = ET.SubElement(sheet_data, f'{{{namespace}}}row', {'r': str(row_number)})
        for column_number, (key, value) in enumerate(values, start=1):
            cell_reference = f'{_column_name(column_number)}{row_number}'
            numeric_value = value
            if row_number > 1 and key in ('cost', 'purchase_cost') and value not in (None, ''):
                try:
                    numeric_value = Decimal(str(value))
                except InvalidOperation:
                    numeric_value = value
            if isinstance(numeric_value, (int, float, Decimal)) and not isinstance(numeric_value, bool):
                cell = ET.SubElement(row_element, f'{{{namespace}}}c', {'r': cell_reference})
                ET.SubElement(cell, f'{{{namespace}}}v').text = str(numeric_value)
            elif value is not None:
                text_value = _text(value)
                cell = ET.SubElement(row_element, f'{{{namespace}}}c', {
                    'r': cell_reference,
                    't': 'inlineStr',
                })
                inline = ET.SubElement(cell, f'{{{namespace}}}is')
                text = ET.SubElement(inline, f'{{{namespace}}}t')
                text.text = text_value
                if text_value[:1].isspace() or text_value[-1:].isspace():
                    text.set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
            else:
                ET.SubElement(row_element, f'{{{namespace}}}c', {'r': cell_reference})

    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '</Types>'
    )
    root_relationships = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    workbook = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    workbook_relationships = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '</Relationships>'
    )

    output = BytesIO()
    with ZipFile(output, 'w', ZIP_DEFLATED) as workbook_file:
        workbook_file.writestr('[Content_Types].xml', content_types)
        workbook_file.writestr('_rels/.rels', root_relationships)
        workbook_file.writestr('xl/workbook.xml', workbook)
        workbook_file.writestr('xl/_rels/workbook.xml.rels', workbook_relationships)
        workbook_file.writestr(
            'xl/worksheets/sheet1.xml',
            ET.tostring(worksheet, encoding='utf-8', xml_declaration=True),
        )
    return output.getvalue()


def export_xlsx_response(rows, columns, filename):
    response = HttpResponse(
        _xlsx_content(rows, columns),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{filename}.xlsx"'
    return response

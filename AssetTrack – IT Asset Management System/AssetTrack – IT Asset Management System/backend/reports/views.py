from datetime import date
from decimal import Decimal, InvalidOperation

from django.db.models import Q
from rest_framework.exceptions import ValidationError
from rest_framework.negotiation import DefaultContentNegotiation
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from assets.models import Asset, AssetAllocation, AssetMaintenance
from .exporting import export_xlsx_response
from .pagination import AssetReportPagination


def parse_report_date(query_params, key, errors):
    value = query_params.get(key)
    if value in (None, ''):
        return None
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() != value:
            raise ValueError
        return parsed
    except (TypeError, ValueError):
        errors[key] = ['Date has wrong format. Use YYYY-MM-DD.']
        return None


def parse_report_id(query_params, key, errors):
    value = query_params.get(key)
    if value in (None, ''):
        return None
    try:
        parsed = int(value)
        if parsed < 1:
            raise ValueError
        return parsed
    except (TypeError, ValueError):
        errors[key] = ['A positive integer is required.']
        return None


def check_date_range(filters, start_key, end_key, errors, label):
    start = filters.get(start_key)
    end = filters.get(end_key)
    if start and end and start > end:
        errors[end_key] = [f'{label} to must be on or after {label} from.']


def validate_status(query_params, key, choices, errors):
    value = query_params.get(key)
    if value in (None, ''):
        return None
    if value not in {choice for choice, _ in choices}:
        errors[key] = [f'"{value}" is not a valid choice.']
        return None
    return value


class PaginatedReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get_report_queryset(self, query_params):
        raise NotImplementedError

    def get_report_values(self, queryset):
        raise NotImplementedError

    def normalize_report_row(self, row):
        return row

    def get(self, request):
        queryset = self.get_report_queryset(request.query_params)
        paginator = AssetReportPagination()
        page = paginator.paginate_queryset(self.get_report_values(queryset), request, view=self)
        rows = [self.normalize_report_row(row) for row in page]
        return paginator.get_paginated_response(rows)


class AssetInventoryReportView(PaginatedReportView):
    def get_report_queryset(self, query_params):
        errors = {}
        filters = {
            key: query_params.get(key, '').strip()
            for key in ('brand', 'vendor', 'search')
        }

        category = query_params.get('category')
        if category not in (None, ''):
            try:
                filters['category'] = int(category)
                if filters['category'] < 1:
                    errors['category'] = ['Ensure this value is greater than or equal to 1.']
            except (TypeError, ValueError):
                errors['category'] = ['A valid integer is required.']

        filters['status'] = validate_status(query_params, 'status', Asset.STATUS_CHOICES, errors)
        for key in ('purchase_date_from', 'purchase_date_to'):
            filters[key] = parse_report_date(query_params, key, errors)
        check_date_range(
            filters, 'purchase_date_from', 'purchase_date_to', errors, 'Purchase date'
        )
        if errors:
            raise ValidationError(errors)

        queryset = Asset.objects.filter(is_active=True, category__is_active=True)
        if filters.get('category') is not None:
            queryset = queryset.filter(category_id=filters['category'])
        if filters.get('brand'):
            queryset = queryset.filter(brand__iexact=filters['brand'])
        if filters.get('status'):
            queryset = queryset.filter(status=filters['status'])
        if filters.get('purchase_date_from'):
            queryset = queryset.filter(purchase_date__gte=filters['purchase_date_from'])
        if filters.get('purchase_date_to'):
            queryset = queryset.filter(purchase_date__lte=filters['purchase_date_to'])
        if filters.get('vendor'):
            queryset = queryset.filter(vendor__iexact=filters['vendor'])
        if filters.get('search'):
            search = filters['search']
            queryset = queryset.filter(
                Q(asset_tag__icontains=search) | Q(name__icontains=search)
                | Q(category__name__icontains=search) | Q(brand__icontains=search)
                | Q(model__icontains=search) | Q(serial_number__icontains=search)
                | Q(vendor__icontains=search)
            )
        return queryset.order_by('id')

    def get_report_values(self, queryset):
        return queryset.values(
            'id', 'asset_tag', 'name', 'brand', 'model', 'serial_number',
            'purchase_date', 'purchase_cost', 'vendor', 'warranty_end_date',
            'status', 'category__name',
        )

    def normalize_report_row(self, row):
        row['category'] = row.pop('category__name')
        if row['purchase_cost'] is not None:
            row['purchase_cost'] = format(row['purchase_cost'], '.2f')
        return row


class AllocationReportView(PaginatedReportView):
    def get_report_queryset(self, query_params):
        errors = {}
        employee_id = query_params.get('employee_id', '').strip()
        department_id = parse_report_id(query_params, 'department_id', errors)
        asset_id = parse_report_id(query_params, 'asset_id', errors)
        allocation_status = validate_status(
            query_params, 'status', AssetAllocation.STATUS_CHOICES, errors
        )
        filters = {
            key: parse_report_date(query_params, key, errors)
            for key in (
                'assigned_date_from', 'assigned_date_to', 'expected_return_date',
                'returned_date_from', 'returned_date_to',
            )
        }
        check_date_range(filters, 'assigned_date_from', 'assigned_date_to', errors, 'Assigned date')
        check_date_range(filters, 'returned_date_from', 'returned_date_to', errors, 'Actual return date')
        if errors:
            raise ValidationError(errors)

        queryset = AssetAllocation.objects.filter(
            asset__is_active=True,
            employee__is_active=True,
            employee__department__is_active=True,
            employee__designation__is_active=True,
        ).select_related('asset', 'employee__department', 'employee__designation')
        if employee_id:
            queryset = queryset.filter(employee__employee_id__iexact=employee_id)
        if department_id:
            queryset = queryset.filter(employee__department_id=department_id)
        if asset_id:
            queryset = queryset.filter(asset_id=asset_id)
        if allocation_status:
            queryset = queryset.filter(status=allocation_status)
        if filters['assigned_date_from']:
            queryset = queryset.filter(assigned_date__gte=filters['assigned_date_from'])
        if filters['assigned_date_to']:
            queryset = queryset.filter(assigned_date__lte=filters['assigned_date_to'])
        if filters['expected_return_date']:
            queryset = queryset.filter(expected_return_date=filters['expected_return_date'])
        if filters['returned_date_from']:
            queryset = queryset.filter(returned_date__gte=filters['returned_date_from'])
        if filters['returned_date_to']:
            queryset = queryset.filter(returned_date__lte=filters['returned_date_to'])
        search = query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(asset__asset_tag__icontains=search) | Q(asset__name__icontains=search)
                | Q(employee__employee_id__icontains=search)
                | Q(employee__first_name__icontains=search)
                | Q(employee__last_name__icontains=search)
                | Q(employee__department__name__icontains=search)
                | Q(employee__designation__name__icontains=search)
                | Q(notes__icontains=search)
            )
        return queryset.order_by('-assigned_date', '-id')

    def get_report_values(self, queryset):
        return queryset.values(
            'id', 'asset__asset_tag', 'asset__name', 'employee__employee_id',
            'employee__first_name', 'employee__last_name',
            'employee__department__name', 'employee__designation__name',
            'assigned_date', 'expected_return_date', 'returned_date', 'status', 'notes',
        )

    def normalize_report_row(self, row):
        row['employee_name'] = f"{row.pop('employee__first_name')} {row.pop('employee__last_name')}".strip()
        for output, source in (
            ('asset_tag', 'asset__asset_tag'), ('asset_name', 'asset__name'),
            ('employee_id', 'employee__employee_id'),
            ('department', 'employee__department__name'),
            ('designation', 'employee__designation__name'),
        ):
            row[output] = row.pop(source)
        return row


class MaintenanceReportView(PaginatedReportView):
    def get_report_queryset(self, query_params):
        errors = {}
        asset_id = parse_report_id(query_params, 'asset_id', errors)
        maintenance_status = validate_status(
            query_params, 'status', AssetMaintenance.STATUS_CHOICES, errors
        )
        filters = {
            key: parse_report_date(query_params, key, errors)
            for key in (
                'reported_date_from', 'reported_date_to',
                'completed_date_from', 'completed_date_to',
            )
        }
        check_date_range(filters, 'reported_date_from', 'reported_date_to', errors, 'Reported date')
        check_date_range(filters, 'completed_date_from', 'completed_date_to', errors, 'Completed date')
        cost_filters = {}
        for key in ('cost_from', 'cost_to'):
            value = query_params.get(key)
            if value in (None, ''):
                cost_filters[key] = None
                continue
            try:
                amount = Decimal(value)
                if not self._is_valid_cost_filter(amount):
                    raise InvalidOperation
                cost_filters[key] = amount
            except (InvalidOperation, TypeError, ValueError):
                cost_field = AssetMaintenance._meta.get_field('cost')
                max_whole_digits = cost_field.max_digits - cost_field.decimal_places
                errors[key] = [
                    f'A non-negative amount with at most {max_whole_digits} whole digits '
                    f'and {cost_field.decimal_places} decimal places is required.'
                ]
                cost_filters[key] = None
        if cost_filters['cost_from'] is not None and cost_filters['cost_to'] is not None:
            if cost_filters['cost_from'] > cost_filters['cost_to']:
                errors['cost_to'] = ['Cost to must be greater than or equal to cost from.']
        if errors:
            raise ValidationError(errors)

        queryset = AssetMaintenance.objects.filter(
            asset__is_active=True,
            asset__category__is_active=True,
        ).select_related('asset__category')
        if asset_id:
            queryset = queryset.filter(asset_id=asset_id)
        if maintenance_status:
            queryset = queryset.filter(status=maintenance_status)
        vendor = query_params.get('vendor', '').strip()
        if vendor:
            queryset = queryset.filter(vendor__iexact=vendor)
        for key, field, operator in (
            ('reported_date_from', 'reported_date', 'gte'),
            ('reported_date_to', 'reported_date', 'lte'),
            ('completed_date_from', 'completed_date', 'gte'),
            ('completed_date_to', 'completed_date', 'lte'),
        ):
            if filters[key]:
                queryset = queryset.filter(**{f'{field}__{operator}': filters[key]})
        if cost_filters['cost_from'] is not None:
            queryset = queryset.filter(cost__gte=cost_filters['cost_from'])
        if cost_filters['cost_to'] is not None:
            queryset = queryset.filter(cost__lte=cost_filters['cost_to'])
        search = query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(asset__asset_tag__icontains=search) | Q(asset__name__icontains=search)
                | Q(asset__category__name__icontains=search)
                | Q(issue_title__icontains=search) | Q(description__icontains=search)
                | Q(vendor__icontains=search) | Q(notes__icontains=search)
            )
        return queryset.order_by('-reported_date', '-id')

    @staticmethod
    def _is_valid_cost_filter(amount):
        if not amount.is_finite() or amount < 0:
            return False

        cost_field = AssetMaintenance._meta.get_field('cost')
        max_digits = cost_field.max_digits
        decimal_places = cost_field.decimal_places
        _, digits, exponent = amount.as_tuple()
        actual_decimal_places = max(-exponent, 0)
        actual_digits = max(len(digits) + max(exponent, 0), actual_decimal_places)
        whole_digits = actual_digits - actual_decimal_places

        return (
            actual_decimal_places <= decimal_places
            and actual_digits <= max_digits
            and whole_digits <= max_digits - decimal_places
        )

    def get_report_values(self, queryset):
        return queryset.values(
            'id', 'asset__asset_tag', 'asset__name', 'asset__category__name',
            'issue_title', 'description', 'reported_date', 'status', 'vendor',
            'cost', 'completed_date', 'notes',
        )

    def normalize_report_row(self, row):
        for output, source in (
            ('asset_tag', 'asset__asset_tag'), ('asset_name', 'asset__name'),
            ('category', 'asset__category__name'), ('maintenance_id', 'id'),
            ('maintenance_status', 'status'), ('completed_date', 'completed_date'),
        ):
            if output != source:
                row[output] = row.pop(source)
        if row['cost'] is not None:
            row['cost'] = format(row['cost'], '.2f')
        return row


REPORTS = {
    'asset-inventory': {
        'view': AssetInventoryReportView,
        'filename': 'asset-inventory-report',
        'headers': [
            ('id', 'ID'), ('asset_tag', 'Asset Tag'), ('name', 'Asset Name'),
            ('category', 'Category'), ('brand', 'Brand'), ('model', 'Model'),
            ('serial_number', 'Serial Number'), ('purchase_date', 'Purchase Date'),
            ('purchase_cost', 'Purchase Cost'), ('vendor', 'Vendor'),
            ('warranty_end_date', 'Warranty End Date'), ('status', 'Lifecycle Status'),
        ],
    },
    'allocation': {
        'view': AllocationReportView,
        'filename': 'allocation-report',
        'headers': [
            ('id', 'Allocation ID'), ('asset_tag', 'Asset Tag'), ('asset_name', 'Asset Name'),
            ('employee_id', 'Employee ID'), ('employee_name', 'Employee Name'),
            ('department', 'Department'), ('designation', 'Designation'),
            ('assigned_date', 'Assigned Date'), ('expected_return_date', 'Expected Return Date'),
            ('returned_date', 'Actual Return Date'), ('status', 'Allocation Status'), ('notes', 'Notes'),
        ],
    },
    'maintenance': {
        'view': MaintenanceReportView,
        'filename': 'maintenance-report',
        'headers': [
            ('maintenance_id', 'Maintenance ID'), ('asset_tag', 'Asset Tag'),
            ('asset_name', 'Asset Name'), ('category', 'Category'),
            ('issue_title', 'Issue Title'), ('description', 'Description'),
            ('reported_date', 'Reported Date'), ('maintenance_status', 'Maintenance Status'),
            ('vendor', 'Vendor'), ('cost', 'Cost'), ('completed_date', 'Completed Date'), ('notes', 'Notes'),
        ],
    },
}


class ReportExportContentNegotiation(DefaultContentNegotiation):
    class _Settings:
        URL_FORMAT_OVERRIDE = ''

    settings = _Settings()


class ReportExportView(APIView):
    permission_classes = [IsAuthenticated]
    content_negotiation_class = ReportExportContentNegotiation

    def get(self, request, report_name):
        export_format = request.query_params.get('format', '').lower()
        if export_format != 'xlsx':
            raise ValidationError({
                'format': ['Unsupported format. Choose xlsx.']
            })

        report = REPORTS[report_name]
        report_view = report['view']()
        queryset = report_view.get_report_queryset(request.query_params)
        values = report_view.get_report_values(queryset)
        rows = [report_view.normalize_report_row(row) for row in values]
        return export_xlsx_response(
            rows=rows,
            columns=report['headers'],
            filename=report['filename'],
        )

from django.urls import path
from .views import (
    AllocationReportView,
    AssetInventoryReportView,
    MaintenanceReportView,
    ReportExportView,
)

urlpatterns = [
    path('asset-inventory/', AssetInventoryReportView.as_view(), name='asset-inventory-report'),
    path('allocation/', AllocationReportView.as_view(), name='allocation-report'),
    path('maintenance/', MaintenanceReportView.as_view(), name='maintenance-report'),
    path('asset-inventory/export/', ReportExportView.as_view(), {'report_name': 'asset-inventory'}, name='asset-inventory-export'),
    path('allocation/export/', ReportExportView.as_view(), {'report_name': 'allocation'}, name='allocation-export'),
    path('maintenance/export/', ReportExportView.as_view(), {'report_name': 'maintenance'}, name='maintenance-export'),
]

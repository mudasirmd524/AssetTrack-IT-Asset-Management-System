from django.db.models import Count, Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from assets.models import Asset
from employees.models import Department, Employee
from .pagination import RecentAssetsPagination


class DashboardOverviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        counts = Asset.objects.filter(is_active=True).aggregate(
            total_assets=Count('id'),
            available_assets=Count('id', filter=Q(status='available')),
            assigned_assets=Count('id', filter=Q(status='allocated')),
            under_maintenance_assets=Count(
                'id', filter=Q(status='under_maintenance')
            ),
        )
        return Response(counts)


class DashboardOrganizationView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        counts = {
            'total_employees': Employee.objects.filter(is_active=True).aggregate(
                total=Count('id')
            )['total'],
            'total_departments': Department.objects.filter(is_active=True).aggregate(
                total=Count('id')
            )['total'],
        }
        return Response(counts)


class DashboardAssetDistributionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        active_assets = Asset.objects.filter(is_active=True)
        total_assets = active_assets.aggregate(total=Count('id'))['total']
        status_counts = {
            row['status']: row['count']
            for row in active_assets.values('status').annotate(count=Count('id'))
        }
        distribution = []
        for status_value, _ in Asset.STATUS_CHOICES:
            count = status_counts.get(status_value, 0)
            percentage = round(count * 100 / total_assets, 2) if total_assets else 0
            distribution.append({
                'status': status_value,
                'count': count,
                'percentage': percentage,
            })

        return Response({
            'total_assets': total_assets,
            'distribution': distribution,
        })


class DashboardRecentAssetsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = Asset.objects.filter(is_active=True).select_related('category').order_by('-created_at')
        paginator = RecentAssetsPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        results = [{
            'id': asset.id,
            'asset_tag': asset.asset_tag,
            'name': asset.name,
            'category': asset.category.name if asset.category_id else None,
            'brand': asset.brand,
            'model': asset.model,
            'purchase_date': asset.purchase_date,
            'status': asset.status,
        } for asset in page]
        return paginator.get_paginated_response(results)

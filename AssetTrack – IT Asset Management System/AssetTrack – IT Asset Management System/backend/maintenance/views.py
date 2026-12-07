from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from assets.models import AssetMaintenance

from .serializers import AssetMaintenanceSerializer


class AssetMaintenanceViewSet(ModelViewSet):
    queryset = AssetMaintenance.objects.select_related('asset').all()
    serializer_class = AssetMaintenanceSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ['asset__asset_tag', 'asset__name', 'issue_title', 'vendor']
    filterset_fields = ['status', 'asset']
    ordering_fields = ['reported_date', 'completed_date', 'cost', 'created_at']
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']
